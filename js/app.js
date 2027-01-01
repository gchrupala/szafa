// Szafa: the room, the wardrobe and the avatar mirror. The sewing table lives in editor.js.
import { Doll, THREE, lightRoom, makeRenderer, texturesReady, HAIR_COLORS } from './stage.js';
import { HAIR_GROUPS, HAIRS, BEARD_STYLES } from './styles.js';
import { POSES, FACE_SHAPES, BUILD, MUSCLE } from './body.js';
import { CUTS } from './cuts.js';
import { ITEMS, ITEM, SETS, CATS, PALETTE } from './catalog.js';
import { sprite, thumbURL, COLS, TW, TH } from './thumbs.js';
import { cat, wardrobe, mirror, table, icon } from './art.js';
import { line } from './cat.js';
import { Studio } from './editor.js';
import { emptyDoc, gitHubRemote, parsePerson, parseRepo, syncOnce, syncPath, SyncError } from './sync.js';

// ---------------------------------------------------------------- small DOM helpers
export const $ = s => document.querySelector(s);
export function h(tag, p = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p)) { if (k.startsWith('aria-')) { if (v != null) e.setAttribute(k, v); continue; } if (v == null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? e.style.setProperty(a, b) : e.style[a] = b; else if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
  if (tag === 'button' && !p.type) e.type = 'button'; e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
export const SWATCHES = ['#fafaf7', '#bfc4cc', '#85888f', '#1b1a1f', '#d3303f', '#f27e6b', '#ee8230', '#f6cf3f', '#a9cc45', '#3f8f54', '#1f8a8a', '#6fcbd3', '#2f6fd0', '#1f2b4d', '#7540ad', '#bda4e0', '#c92d84', '#ee86ae', '#6d452e', '#c89a63', '#f5ecd9'];
/** A row of colours plus a free colour picker. */
export function swatches(value, on, list = SWATCHES, label = 'Colour') {
  const row = h('div', { class: 'swatches', role: 'group', 'aria-label': label }), names = Array.isArray(list) ? list.map(c => [c, c]) : Object.entries(list);
  const mark = v => { for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.c === v); any.style.setProperty('--c', v || '#fff'); };
  const pick = h('input', { type: 'color', value: value || '#ffffff', 'aria-label': label + ': any colour', oninput: e => { mark(e.target.value); on(e.target.value); } }), any = h('label', { class: 'any', title: 'Any colour' }, pick);
  row.append(any, ...names.map(([n, c]) => h('button', { class: 'sw', 'data-c': c, style: { '--c': c }, 'aria-label': n, title: n, onclick: () => { mark(c); pick.value = c; on(c); } }))); mark(value); return row;
}
export function slider(label, value, on, { min = -1, max = 1, step = .02, show } = {}) {
  const out = h('output', {}, show ? show(value) : ''), i = h('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: () => { out.textContent = show ? show(+i.value) : ''; on(+i.value); } });
  return h('label', { class: 'slider' }, h('span', {}, label, out), i);
}

// ---------------------------------------------------------------- state
const KEY = 'szafa.v2', OLD_KEY = 'szafa.v1'; // v1 held a single avatar; it is read once and left alone
const newId = () => 'av-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Each avatar (a "person" here) has a name, a body and its own outfit. `at` is the time of the last change, 0 if untouched.
const person = (name = 'My avatar', id = newId()) => ({ id, name, at: 0, av: { gender: 0, height: 168, build: 0, muscle: .2, shape: 'oval', face: {}, skin: '#c98d68', hair: 'long01', hairColor: '#35221a', brows: 'eyebrow010', eyes: 'brown', mood: 'smile' }, worn: SETS[0].items.map(id => structuredClone(ITEM.get(id))), pose: 'relaxed', tuck: null });
/** Fills gaps, and leaves out clothes this version cannot sew. */
const whole = p => { const d = person(); return { ...d, ...p, name: typeof p.name === 'string' && p.name ? p.name : d.name, av: { ...d.av, mood: null, ...p.av }, worn: Array.isArray(p.worn) ? p.worn.filter(w => w && CUTS[w.cut]) : d.worn, pose: POSES[p.pose] ? p.pose : 'relaxed', tuck: p.tuck ?? null }; };
/** state.av, worn, pose and tuck always mean those of the avatar in the room. */
function makeState(s) {
  s = { people: [], who: null, mine: [], ats: {}, gone: {}, toured: false, cat: 'Costumes', ...s }; if (!s.people.length) s.people = [person()]; if (!s.people.some(p => p.id === s.who)) s.who = s.people[0].id;
  for (const k of ['av', 'worn', 'pose', 'tuck']) Object.defineProperty(s, k, { get: () => cur()[k], set: v => { cur()[k] = v; } }); return s;
}
const cur = () => state.people.find(p => p.id === state.who) || state.people[0];
let state = makeState();
/** Data saved before there were several avatars. */
function upgrade(s) {
  const { av, worn, pose, tuck, avAt, lookAt, ats, ...rest } = s, at = Math.max(avAt ?? 1, lookAt ?? 1);
  return { ...rest, mine: s.mine || [], ats: ats || Object.fromEntries((s.mine || []).map((d, i, l) => [d.id, l.length - i])), people: [{ id: link ? 'first' : newId(), name: 'My avatar', at, av, worn, pose, tuck }] }; // 'first' is the one in an older shared file
}
const load = () => { for (const k of [KEY, OLD_KEY]) try { const s = JSON.parse(localStorage.getItem(k)); if (Array.isArray(s?.people) && s.people.length) return s; if (s?.av && Array.isArray(s.worn)) return upgrade(s); } catch { } return null; };
let saveFails = false;
function save() { stamp(); store(); }
function store() { try { localStorage.setItem(KEY, JSON.stringify(state)); saveFails = false; } catch { if (!saveFails) toast('This browser is not letting me save. Your clothes will be gone when you close the page.'); saveFails = true; } }

// Times of changes: `at` for each avatar, ats for designs, gone for thrown-away ones. Sync keeps the later change.
let seen = '';
const bare = d => { const { draft, ...rest } = d; return rest; }, valueOf = p => ({ name: p.name, av: p.av, worn: p.worn.map(bare), pose: p.pose, tuck: p.tuck });
const after = t => Math.max(Date.now(), (t || 0) + 1);
function remember() { seen = JSON.stringify(valueOf(cur())); }
function stamp() { const was = seen; remember(); if (seen !== was) { cur().at = after(cur().at); scheduleSync(); } }
/** A design changed or went away: the same for the avatars who are not in the room. */
function others(id, fn) { for (const p of state.people) if (p !== cur() && p.worn.some(w => w.id === id)) { p.worn = fn(p.worn); p.at = after(p.at); } }

let toastT;
export function toast(text, action, fn) {
  const t = $('#toast'); t.replaceChildren(h('span', {}, text), ...(action ? [h('button', { onclick: () => { t.classList.remove('on'); fn(); } }, action)] : [])); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), action ? 7000 : 4200);
}
/** In-page question (browser pop-ups are not available everywhere). */
export function ask(title, yes, fn) {
  const d = h('div', { class: 'ask', role: 'alertdialog', 'aria-label': title }, h('div', { class: 'card' }, h('p', {}, title), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => d.remove() }, 'Cancel'), h('button', { class: 'btn main', onclick: () => { d.remove(); fn(); } }, yes))));
  d.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); d.remove(); } }; $('#app').append(d); d.querySelector('.main').focus();
}

// ---------------------------------------------------------------- the stage
const canvas = $('#stage'), view = $('#view');
let R, scene, cam, doll, yaw = -.3, yawTo = -.3, zoom = 1, focus = .5, dirty = true, frame = null, showing = null, builtKey = '';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Phones and tablets refuse 3D for a while after a graphics crash or when memory is short. So startup tries again, with
// lighter graphics, and a device that lost its graphics while the app was in use keeps the lighter ones.
const LITE = 'szafa.lite'; let lite = false, why = ''; try { lite = !!localStorage.getItem(LITE); } catch { /* no storage */ }
canvas.addEventListener('webglcontextcreationerror', e => why = e.statusMessage || why);
async function openGraphics() {
  for (const wait of [0, 0, 700, 1500, 3000]) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    try { return makeRenderer(canvas, { lite }); } catch (e) { why ||= e.message; lite = true; }
  }
  return null;
}
function trouble(text, detail) {
  $('#loading')?.remove(); $('#trouble')?.remove();
  $('#app').append(h('div', { id: 'trouble', role: 'alert' }, h('p', {}, text), h('button', { class: 'btn main', onclick: () => location.reload() }, 'Try again'), detail && h('small', {}, 'Details: ' + String(detail).slice(0, 300))));
}
function initStage() {
  scene = new THREE.Scene(); const { relight } = lightRoom(R, scene, lite);
  canvas.addEventListener('webglcontextlost', () => { if (!document.hidden) try { localStorage.setItem(LITE, '1'); } catch { /* no storage */ } });
  canvas.addEventListener('webglcontextrestored', () => { relight(); pendingBuild = dirty = true; }); cam = new THREE.PerspectiveCamera(24, 1, 1, 400);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: .26, color: '#2a1020' })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  doll = new Doll({ texSize: Math.min(lite ? 512 : 1024, R.capabilities.maxTextureSize) }); scene.add(doll.group);
  new ResizeObserver(size).observe(view); size(); window.addEventListener('tex', () => dirty = true); requestAnimationFrame(tick);
}
function size() { const r = view.getBoundingClientRect(); if (!r.width || !r.height) return; R.setPixelRatio(Math.min(lite ? 1 : 2, devicePixelRatio || 1)); R.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; dirty = true; }
const ease = { y0: null }; // c: 0 keeps the floor in place on narrow screens, 1 keeps the middle
function shot() { // what the camera should frame, in decimetres, and the padding around it in pixels
  const r = view.getBoundingClientRect(), J = doll.body?.J, top = doll.top || 18, head = J ? J.head[1] : 15;
  const m = frame || app.dataset.mode; if (m === 'face') return { y0: head - 1.5, y1: head + 2.55, t: 10, b: 10, c: 1, r };
  if (m === 'home') return { y0: -.25, y1: Math.max(top, 17.4) + .2, t: r.height * .05, b: innerWidth < 760 ? 148 : Math.max(96, r.height * .11), r };
  if (m === 'studio' && doll.wear) { const [a, b] = doll.wear, k = Math.max(0, 5 - (b - a)) / 2; return { y0: a - k - .4, y1: b + k + .4, t: 14, b: 14, r }; } // look at the garment itself
  return { y0: -.3, y1: top + .2, t: 14, b: 14, r };
}
function tick() {
  requestAnimationFrame(tick); if (document.hidden) return;
  if (pendingBuild) { pendingBuild = false; rebuild(); }
  if (Math.abs(yawTo - yaw) > .002) { yaw += (yawTo - yaw) * (calm.matches ? 1 : .2); dirty = true; }
  const s = shot(), k = ease.y0 == null || calm.matches ? 1 : .22; if (!s.r.width) return;
  s.c ??= 0; for (const q of ['y0', 'y1', 't', 'b', 'c']) { const v = ease[q] ?? s[q]; ease[q] = v + (s[q] - v) * k; if (Math.abs(ease[q] - v) > .002) dirty = true; }
  if (!dirty) return; dirty = false;
  const H = s.r.height, p = Math.max(5, H - ease.t - ease.b) / (ease.y1 - ease.y0), wide = frame === 'face' ? 4.4 : app.dataset.mode === 'studio' ? 7 : app.dataset.mode === 'home' ? 11.5 : 8.6, pp = Math.min(p, s.r.width / wide) * zoom;
  const mid = ease.y0 + (ease.y1 - ease.y0) * focus, low = ease.y0 + (H / 2 - ease.b) / (pp / zoom), base = low + ((ease.y0 + ease.y1) / 2 - low) * ease.c, cy = base + (mid - base) * Math.min(1, (zoom - 1) * 1.6), d = H / pp / 2 / Math.tan(cam.fov * Math.PI / 360);
  cam.position.set(0, cy + d * .045, d); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); doll.group.rotation.y = yaw; R.render(scene, cam);
}
let pendingBuild = false;
const HIDES = new Set(['head', 'face', 'mask', 'ears', 'back']); // nothing may cover the face while it is being edited
const undressed = () => app.dataset.mode === 'avatar' && avTab === 'Body'; // body shape is judged without clothes, in underwear if state.undies
const outfit = () => showing || (undressed() ? [] : frame === 'face' ? state.worn.filter(d => !HIDES.has(CUTS[d.cut].slot)) : state.worn);
const FRINGES = new Set(['short03', 'bob01', 'bob02', 'braid01', 'layered', 'wavybob', 'waves', 'bouncy', 'midfringe', 'layeredbob', 'longlayers', 'neat']); // these hang over an eye
const pinned = () => frame === 'face' && (avTab === 'Features' || avTab === 'Face shape') && FRINGES.has(state.av.hair);
/** Show other clothes than the worn ones (the studio does this); null goes back. */
function show(list) { showing = list; pendingBuild = true; }
const refresh = () => { pendingBuild = true; save(); };
function rebuild() {
  doll.build(pinned() ? { ...state.av, hair: 'ponytail01' } : state.av, outfit(), { pose: app.dataset.mode === 'studio' ? 'show' : frame === 'face' ? 'relaxed' : state.pose, tuck: state.tuck, bare: undressed() && (state.undies ? 'underwear' : true) });
  const b = new THREE.Box3(), c = new THREE.Box3(); doll.group.rotation.y = 0; doll.group.updateMatrixWorld(true); doll.group.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox); if (m.name === 'cloth' || m.name === 'extra') c.union(m.geometry.boundingBox); } }); doll.wear = c.isEmpty() ? null : [c.min.y, c.max.y]; doll.top = b.max.y; dirty = true; $('#loading')?.remove();
}
{ // drag turns, wheel and pinch zoom
  const P = new Map(); let d0 = 0, z0 = 1;
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, e); if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); z0 = zoom; } };
  canvas.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; if (P.size === 1) { yawTo += (e.clientX - o.clientX) * .011; if (zoom > 1) focus = Math.min(1, Math.max(0, focus + (e.clientY - o.clientY) / view.clientHeight / zoom)); dirty = true; } P.set(e.pointerId, e); if (P.size === 2) { const [a, b] = [...P.values()]; zoom = Math.min(4, Math.max(1, z0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / d0)); dirty = true; } };
  canvas.onpointerup = canvas.onpointercancel = e => P.delete(e.pointerId);
  canvas.addEventListener('wheel', e => { e.preventDefault(); const z = Math.min(4, Math.max(1, zoom * Math.exp(-e.deltaY * .0015))); if (zoom === 1 && z > 1) focus = 1 - (e.offsetY / view.clientHeight); zoom = z; dirty = true; }, { passive: false });
}

// ---------------------------------------------------------------- getting dressed
const slotOf = d => { const c = CUTS[d.cut]; return c.slot + (c.over && c.slot !== 'outer' ? '+' : ''); };
const CLASH = { top: ['dress'], 'top+': [], bottom: ['dress', 'dress+'], dress: ['top', 'bottom', 'dress+'], 'dress+': ['bottom', 'dress'] };
function putOn(list, d) { const s = slotOf(d), out = new Set([s, ...(CLASH[s] || [])]); return [...list.filter(w => !out.has(slotOf(w))), structuredClone(d)]; }
function wear(d) { const on = state.worn.some(w => w.id === d.id); state.worn = on ? state.worn.filter(w => w.id !== d.id) : putOn(state.worn, d); refresh(); }
function wearSet(s) { const old = state.worn; news = 'set'; state.worn = s.items.reduce((l, id) => putOn(l, ITEM.get(id)), []); refresh(); toast(`${s.name} is on.`, 'Undo', () => { state.worn = old; refresh(); if (app.dataset.mode === 'wardrobe') drawWardrobe(); }); }
function surprise() {
  const any = l => l[Math.random() * l.length | 0], of = (...c) => any(ITEMS.filter(i => c.includes(i.cat))), old = state.worn; let w = [];
  for (const d of [...(Math.random() < .35 ? [of('Dresses', 'One-pieces')] : [of('Tops', 'Hoodies & knits'), of('Trousers', 'Skirts', 'Shorts')]), of('Shoes'), Math.random() < .45 && of('Jackets & coats'), Math.random() < .5 && of('Hats & headwear'), Math.random() < .4 && of('Jewellery'), Math.random() < .3 && of('Glasses & masks', 'Scarves, ties & gloves', 'Belts & bags')].filter(Boolean)) w = putOn(w, d);
  state.worn = w; refresh(); say('surprise'); toast('How about this?', 'Undo', () => { state.worn = old; refresh(); });
}

// ---------------------------------------------------------------- moving around
const app = $('#app'), panel = $('#panel');
function go(mode) {
  app.dataset.mode = mode; panel.hidden = mode === 'home' || mode === 'studio'; $('#studio').hidden = mode !== 'studio'; zoom = 1; frame = null; if (mode !== 'studio') showing = null; pendingBuild = true; size();
  if (mode === 'home') { drawDock(); yawTo = -.3; if (news) say(news); news = null; } else quiet();
  if (mode === 'wardrobe') drawWardrobe(); if (mode === 'avatar') drawAvatar(); if (mode === 'sync') drawSync();
  if (mode !== 'home' && mode !== 'studio') panel.querySelector('h1').focus({ preventScroll: true });
}
const head = (title, ...more) => h('header', { class: 'bar' }, h('button', { class: 'round', 'aria-label': 'Back to the room', onclick: () => go('home'), html: icon.back }), h('h1', { tabindex: -1 }, title), ...more);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#tour').hidden) endTour(); else if (panel.hidden === false) go('home'); } });

function drawDock() {
  const names = Object.entries(POSES).filter(([k]) => k !== 'show'), i = names.findIndex(([k]) => k === state.pose);
  const tool = (ic, label, fn, more = {}) => h('button', { class: 'tool', onclick: fn, ...more }, h('span', { html: icon[ic] }), h('b', {}, label));
  $('#dock').replaceChildren(
    tool('pose', names[Math.max(0, i)][1].name, () => { state.pose = names[(i + 1) % names.length][0]; refresh(); drawDock(); }, { 'aria-label': 'Change pose. Now: ' + names[Math.max(0, i)][1].name }),
    tool('tuck', state.tuck === true ? 'Tucked in' : state.tuck === false ? 'Untucked' : 'Tuck: auto', () => { state.tuck = state.tuck == null ? true : state.tuck ? false : null; refresh(); drawDock(); }),
    tool('dice', 'Surprise me', surprise),
    tool('hanger', 'Take all off', () => { const old = state.worn; if (!old.length) return toast('Nothing left to take off.'); state.worn = []; refresh(); say('off'); toast('Everything is back in the wardrobe.', 'Undo', () => { state.worn = old; refresh(); }); }));
}

// ---------------------------------------------------------------- wardrobe
let query = '', colouring = null, limit = 120;
const mineSprite = d => ({ backgroundImage: `url(${d.thumb})`, backgroundSize: 'contain' });
const card = (id, name, style, on, fn, extra) => h('div', { class: 'card-wrap' }, h('button', { class: 'item', 'aria-pressed': on, 'data-id': id, onclick: fn }, h('i', { style }), h('span', {}, name)), extra);
function drawWardrobe() {
  const list = [['mine', 'My designs'], ['Costumes', 'Costumes'], ['Outfits', 'Outfits'], ...CATS.map(c => [c, c])];
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Shelves' }, list.map(([k, n]) => h('button', { class: 'chip', 'aria-pressed': !query && state.cat === k, onclick: () => { query = ''; find.value = ''; state.cat = k; limit = 120; save(); mark(); drawShelf(true); } , 'data-k': k }, n)));
  const mark = () => { for (const c of chips.children) c.setAttribute('aria-pressed', !query && c.dataset.k === state.cat); };
  const find = h('input', { type: 'search', id: 'find', placeholder: 'Search clothes', 'aria-label': 'Search clothes', value: query, oninput: () => { query = find.value.trim(); limit = 120; mark(); drawShelf(true); } });
  panel.replaceChildren(head('Wardrobe', h('label', { class: 'find' }, h('span', { html: icon.search }), find)), h('div', { id: 'worn' }), chips, h('div', { id: 'shelf', class: 'shelf' }));
  drawWorn(); drawShelf(); chips.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function drawWorn() {
  const box = $('#worn'); if (!box) return; if (!state.worn.some(w => w.id === colouring)) colouring = null; const w = state.worn.find(w => w.id === colouring);
  box.replaceChildren(h('div', { class: 'wornrow', role: 'group', 'aria-label': 'Wearing now' }, state.worn.length ? state.worn.map(d => h('div', { class: 'worn' + (d.id === colouring ? ' on' : '') }, h('button', { class: 'wornpic', 'aria-label': `Change the colours of ${d.name}`, 'aria-expanded': d.id === colouring, title: d.name, onclick: () => { colouring = colouring === d.id ? null : d.id; drawWorn(); } }, h('i', { style: d.thumb ? mineSprite(d) : sprite(d.id) }), h('em', { style: { background: d.color } })), h('button', { class: 'off', 'aria-label': 'Take off ' + d.name, onclick: () => { wear(d); drawWorn(); drawShelf(); }, html: icon.close }))) : h('p', { class: 'hint' }, 'Nothing on yet. Tap something to try it on.')));
  if (w) { const ed = (label, v, fn) => h('div', { class: 'field' }, h('span', {}, label), swatches(v, c => { fn(c); refresh(); }, SWATCHES, label)); const second = CUTS[w.cut].trim || (CUTS[w.cut].extras || []).length || CUTS[w.cut].slot === 'head';
    box.append(h('div', { class: 'recolour' }, h('b', {}, w.name), ed('Main', w.color, c => w.color = c), second && ed('Second', w.color2 || '#ffffff', c => w.color2 = c), w.pattern && !/^(galaxy|multistripe|sunset)$/.test(w.pattern.type) && ed('Pattern', w.pattern.color || '#ffffff', c => w.pattern = { ...w.pattern, color: c, tint: true }))); }
}
function drawShelf(top) {
  const box = $('#shelf'); if (!box) return; const on = id => state.worn.some(w => w.id === id), again = () => { drawWorn(); for (const b of box.querySelectorAll('.item[data-id]')) b.setAttribute('aria-pressed', on(b.dataset.id)); };
  const one = d => card(d.id, d.name, sprite(d.id), on(d.id), () => { wear(d); again(); }), set = s => card(s.id, s.name, sprite(s.id), false, () => { wearSet(s); again(); });
  const own = d => card(d.id, d.name, mineSprite(d), on(d.id), () => { wear(d); again(); }, h('div', { class: 'own' }, h('button', { 'aria-label': 'Change ' + d.name, title: 'Change', onclick: () => studio.open(d), html: icon.edit }), h('button', { 'aria-label': 'Throw away ' + d.name, title: 'Throw away', onclick: () => ask(`Throw away “${d.name}”?`, 'Throw away', () => { state.mine = state.mine.filter(m => m.id !== d.id); state.gone[d.id] = after(state.ats[d.id]); delete state.ats[d.id]; scheduleSync(); state.worn = state.worn.filter(m => m.id !== d.id); others(d.id, l => l.filter(w => w.id !== d.id)); refresh(); drawWorn(); drawShelf(); }), html: icon.trash })));
  let out = [], more = false;
  if (query) { const q = query.toLowerCase().split(/\s+/), ok = (...t) => { const s = t.join(' ').toLowerCase(); return q.every(w => s.includes(w)); }; const a = [...state.mine.filter(d => ok(d.name, 'my designs')).map(own), ...SETS.filter(s => ok(s.name, s.tags)).map(set), ...ITEMS.filter(i => ok(i.name, i.cat, i.cut)).map(one)]; more = a.length > limit; out = a.slice(0, limit); if (!a.length) out = [h('p', { class: 'hint wide' }, `Nothing called “${query}”. You could make it at the sewing table.`)]; }
  else if (state.cat === 'mine') out = [h('div', { class: 'card-wrap' }, h('button', { class: 'item new', onclick: () => studio.open() }, h('i', { html: icon.plus }), h('span', {}, 'Design something'))), ...state.mine.map(own)];
  else if (state.cat === 'Costumes' || state.cat === 'Outfits') { out = SETS.filter(s => s.tags === (state.cat === 'Costumes' ? 'costume' : 'outfit')).map(set); }
  else out = ITEMS.filter(i => i.cat === state.cat).map(one);
  box.replaceChildren(...out, ...(more ? [h('button', { class: 'btn wide', onclick: () => { limit += 120; drawShelf(); } }, 'Show more')] : [])); if (top) box.scrollTop = 0;
}

// ---------------------------------------------------------------- avatar
const SKINS = { Porcelain: '#f3d3c0', Ivory: '#ecc4a8', Peach: '#e3b293', Sand: '#d9a07c', Honey: '#c98d68', Olive: '#b98a5e', Caramel: '#a9714b', Chestnut: '#8a5a3c', Cocoa: '#704630', Espresso: '#5b3a28', Ebony: '#432a1e', 'Alien green': '#8fbf7a', 'Sea blue': '#7fa9d6', Lilac: '#b79ad6' };
const SHAPES = { oval: 'Oval', round: 'Round', square: 'Square', rectangular: 'Long', triangular: 'Pear', invertedtriangular: 'Heart', diamond: 'Diamond' };
const EYES = { Brown: ['brown', '#4f2f1c'], Hazel: ['brownlight', '#8a5c2c'], Green: ['green', '#5b7f45'], Blue: ['blue', '#5a8fc4'], 'Deep blue': ['deepblue', '#2c4f9a'], 'Sea green': ['bluegreen', '#3f8f93'], Grey: ['grey', '#8b949c'] };
const FEATURES = {
  Head: [['headWidth', 'Width'], ['headLength', 'Length'], ['forehead', 'Forehead'], ['cheekbones', 'Cheekbones'], ['cheeks', 'Cheeks']], Jaw: [['jaw', 'Jaw width'], ['chinWidth', 'Chin width'], ['chinHeight', 'Chin length'], ['chinOut', 'Chin forward']],
  Eyes: [['eyeSize', 'Size'], ['eyeSpace', 'Spacing'], ['eyeTilt', 'Tilt'], ['eyeOpen', 'Openness'], ['eyeFold', 'Eyelid fold']], Eyebrows: [['browHeight', 'Height'], ['browAngle', 'Angle']], Nose: [['noseWidth', 'Width'], ['noseLength', 'Length'], ['noseOut', 'Forward'], ['noseBridge', 'Bridge'], ['noseTip', 'Tip'], ['nostrils', 'Nostrils']],
  Mouth: [['mouthWidth', 'Width'], ['upperLip', 'Upper lip'], ['lowerLip', 'Lower lip'], ['mouthHeight', 'Height']], 'Ears and neck': [['earSize', 'Ear size'], ['earOut', 'Ears out'], ['earPoint', 'Elf ears', 0], ['neckWidth', 'Neck width']],
};
const PARTS = [['shoulders', 'Shoulders'], ['breasts', 'Breasts'], ['waist', 'Waist'], ['hips', 'Hips'], ['buttocks', 'Buttocks']];
const MOODS = [[null, 'Calm'], ['smile', 'Smiling'], ['happy', 'Happy'], ['surprised', 'Surprised'], ['sad', 'Sad'], ['serious', 'Serious']];
const ALL = 'My avatars'; let avTab = ALL;
// Little portraits, taken with the room's own camera so that weak devices need no second 3D picture.
const faces = new Map(); let sitter, sitting = 0;
function portrait() {
  const c = h('canvas', { width: 168, height: 208 }), y = sitter.body.J.head[1], tall = 7.4, k = Math.max(1, 168 / 208 * canvas.height / canvas.width), eye = cam.clone(), d = tall * k / 2 / Math.tan(eye.fov * Math.PI / 360); // k: fits a very narrow view
  eye.position.set(0, y - .6, d); eye.lookAt(0, y - .6, 0); scene.add(sitter.group); doll.group.visible = false; sitter.group.rotation.y = -.3; R.render(scene, eye);
  const H = canvas.height / k, W = H * 168 / 208; c.getContext('2d').drawImage(canvas, (canvas.width - W) / 2, (canvas.height - H) / 2, W, H, 0, 0, 168, 208);
  scene.remove(sitter.group); doll.group.visible = true; if (!pendingBuild) R.render(scene, cam); dirty = true; return c.toDataURL('image/webp', .8);
}
async function takePortraits(box) { // one at a time, so the page stays awake
  const turn = ++sitting;
  for (const p of [...state.people]) {
    const old = faces.get(p.id); if (old?.at === p.at) continue; await new Promise(r => setTimeout(r, 60)); if (turn !== sitting || !box.isConnected) return;
    try { sitter ||= new Doll({ texSize: 256 }); sitter.build(p.av, p.worn, { pose: 'relaxed', tuck: p.tuck }); await texturesReady(); if (turn !== sitting || !box.isConnected) return; const url = portrait(); faces.set(p.id, { at: p.at, url }); const i = box.querySelector(`[data-id="${p.id}"] i`); if (i) i.style.backgroundImage = `url(${url})`; } catch (e) { console.warn('portrait', e); }
  }
  sitter?.clear();
}
function meet(p) { save(); state.who = p.id; remember(); refresh(); }
const freeName = () => { let n = state.people.length + 1; while (state.people.some(p => p.name === `Avatar ${n}`)) n++; return `Avatar ${n}`; };
function addPerson(p, text) { news = 'person'; p.at = after(0); save(); state.people.push(p); meet(p); scheduleSync(); drawAvatar(); toast(text); }
function peopleTab() {
  const me = cur(), one = p => h('div', { class: 'card-wrap' }, h('button', { class: 'item', 'aria-pressed': p === cur(), 'data-id': p.id, onclick: () => { if (p === cur()) return; meet(p); drawAvatar(); toast(`${p.name} is in the room.`); } }, h('i', { style: { backgroundImage: faces.has(p.id) ? `url(${faces.get(p.id).url})` : 'none', backgroundSize: 'contain' } }), h('span', {}, p.name)),
    state.people.length > 1 && h('div', { class: 'own' }, h('button', { 'aria-label': 'Remove ' + p.name, title: 'Remove', html: icon.trash, onclick: () => ask(`Remove ${p.name} and their outfit? Your designs stay.`, 'Remove', () => { save(); state.people = state.people.filter(q => q.id !== p.id); state.gone[p.id] = after(p.at); faces.delete(p.id); if (state.who === p.id) state.who = state.people[0].id; remember(); scheduleSync(); refresh(); drawAvatar(); toast(`${p.name} is gone.`); }) })));
  const grid = h('div', { class: 'people' }, h('div', { class: 'card-wrap' }, h('button', { class: 'item new', id: 'new-avatar', onclick: () => addPerson(person(freeName()), 'Say hello to someone new.') }, h('i', { html: icon.plus }), h('span', {}, 'New avatar'))), state.people.map(one));
  const name = h('input', { type: 'text', id: 'avatar-name', maxlength: 30, value: me.name, autocomplete: 'off', oninput: () => { me.name = name.value.trim() || 'My avatar'; save(); const t = grid.querySelector(`[data-id="${me.id}"] span`); if (t) t.textContent = me.name; } });
  takePortraits(grid);
  return [h('p', { class: 'hint' }, 'Tap one to bring them into the room. Each has their own outfit, and they all share your designs.'), grid, h('label', { class: 'named' }, h('span', {}, 'Name'), name),
    h('button', { class: 'btn', id: 'copy-avatar', onclick: () => addPerson({ ...structuredClone(me), id: newId(), name: freeName() }, `A copy of ${me.name}. Change anything you like.`) }, 'Make a copy')];
}
function drawAvatar() {
  const a = state.av, set = (k, v) => { a[k] = v; refresh(); }, tabs = [ALL, 'Body', 'Skin', 'Hair', 'Facial hair', 'Face shape', 'Features'], body = h('div', { class: 'form' });
  const sheetPic = (name, n, i, rows = Math.ceil(n / COLS)) => ({ backgroundImage: `url(assets/thumbs/${name}.webp)`, backgroundSize: `${COLS * 100}% ${rows * 100}%`, backgroundPosition: `${i % COLS / (COLS - 1) * 100}% ${rows > 1 ? (i / COLS | 0) / (rows - 1) * 100 : 0}%` });
  const field = (t, ...k) => h('section', { class: 'group' }, h('h2', {}, t), ...k), pics = (L, cur, name, fn, all = L) => h('div', { class: 'pics' }, L.map(([k, n]) => h('button', { class: 'item', 'aria-pressed': k === (cur || null), onclick: e => { for (const b of body.querySelectorAll('.pics > .item')) b.setAttribute('aria-pressed', b === e.currentTarget); fn(k); } }, h('i', { style: sheetPic(name, all.length, all.findIndex(x => x[0] === k)) }), h('span', {}, n))));
  const fill = () => {
    frame = avTab === 'Body' || avTab === ALL ? null : 'face'; zoom = 1; if (frame) yawTo = avTab === 'Hair' ? -.5 : -.12; pendingBuild = true; let k = [];
    if (avTab === ALL) k = peopleTab();
    if (avTab === 'Body') { const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Gender' }, [['Female', 0], ['In between', .5], ['Male', 1]].map(([n, v]) => h('button', { 'aria-pressed': Math.abs(a.gender - v) < .01, onclick: e => { set('gender', v); flat(); g.querySelector('input').value = v; for (const b of seg.children) b.setAttribute('aria-pressed', b === e.target); } }, n))), g = slider('Fine-tune', a.gender, v => { set('gender', v); flat(); for (const b of seg.children) b.setAttribute('aria-pressed', false); }, { min: 0, max: 1 });
      const wear = h('div', { class: 'seg', role: 'group', 'aria-label': 'Underwear' }, [['Off', false], ['On', true]].map(([n, v]) => h('button', { 'aria-pressed': !!state.undies === v, onclick: e => { state.undies = v; refresh(); for (const b of wear.children) b.setAttribute('aria-pressed', b === e.target); } }, n)));
      const figure = Object.fromEntries(PARTS.map(([p, n]) => [p, slider(n, a.figure?.[p] || 0, v => set('figure', { ...a.figure, [p]: v }))]));
      const flat = () => { const i = figure.breasts.querySelector('input'); i.min = a.gender >= .99 ? 0 : -1; i.value = a.figure?.breasts || 0; }; flat(); // a male chest has nothing to take away
      k = [field('Underwear on this screen', wear), field('Gender', seg, g), field('Height', slider('Height', a.height, v => set('height', v), { min: 140, max: 205, step: 1, show: v => `${v} cm` })), field('Build', slider('Slim to broad', a.build || 0, v => set('build', v), { min: BUILD[0], max: BUILD[1] }), slider('Soft to muscular', a.muscle || 0, v => set('muscle', v), { min: MUSCLE[0], max: MUSCLE[1] })),
        field('Figure', ...Object.values(figure), h('button', { class: 'btn', onclick: () => { set('figure', {}); fill(); } }, 'Reset figure'))]; }
    if (avTab === 'Skin') k = [field('Skin colour', swatches(a.skin, c => set('skin', c), SKINS, 'Skin colour'))];
    if (avTab === 'Hair') k = [...Object.entries(HAIR_GROUPS).map(([t, L]) => field(t, pics(L, a.hair, 'hair', v => set('hair', v), HAIRS))), field('Hair colour', swatches(a.hairColor, c => set('hairColor', c), HAIR_COLORS, 'Hair colour')), field('Eyebrow colour', swatches(a.browColor || a.hairColor, c => set('browColor', c), HAIR_COLORS, 'Eyebrow colour'), h('button', { class: 'btn small', onclick: () => { set('browColor', null); drawAvatar(); } }, 'Match my hair'))];
    if (avTab === 'Facial hair') k = [field('Style', pics(BEARD_STYLES, a.beard, 'beards', v => set('beard', v))), field('Colour', swatches(a.beardColor || a.hairColor, c => set('beardColor', c), HAIR_COLORS, 'Facial hair colour'), h('button', { class: 'btn small', onclick: () => { set('beardColor', null); drawAvatar(); } }, 'Match my hair'))];
    if (avTab === 'Face shape') k = [field('Shape', pics(FACE_SHAPES.map(s => [s, SHAPES[s]]), a.shape, 'shapes', v => set('shape', v)))];
    if (avTab === 'Features') { const eye = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Eye colour' }, Object.entries(EYES).map(([n, [v, c]]) => h('button', { class: 'sw', style: { '--c': c }, title: n, 'aria-label': n, 'aria-pressed': a.eyes === v, onclick: e => { set('eyes', v); for (const b of eye.children) b.setAttribute('aria-pressed', b === e.currentTarget); } }))); const bn = () => a.brows ? +a.brows.slice(-3) : 0, lab = h('b', {}, `Style ${bn()} of 12`), step = d => { const n = (bn() - 1 + d + 12) % 12 + 1; set('brows', 'eyebrow' + String(n).padStart(3, '0')); lab.textContent = `Style ${n} of 12`; };
      const mood = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Expression' }, MOODS.map(([v, n]) => h('button', { class: 'chip', 'aria-pressed': (a.mood || null) === v, onclick: e => { set('mood', v); for (const b of mood.children) b.setAttribute('aria-pressed', b === e.target); } }, n)));
      k = [field('Expression', mood), field('Eye colour', eye), ...Object.entries(FEATURES).map(([t, L]) => field(t, t === 'Eyebrows' && h('div', { class: 'stepper' }, h('button', { class: 'round', 'aria-label': 'Previous eyebrows', onclick: () => step(-1), html: icon.back }), lab, h('button', { class: 'round next', 'aria-label': 'Next eyebrows', onclick: () => step(1), html: icon.back })), ...L.map(([f, n, min]) => slider(n, a.face[f] || 0, v => { a.face = { ...a.face, [f]: v }; refresh(); }, { min: min ?? -1 })))), h('button', { class: 'btn', onclick: () => { a.face = {}; refresh(); fill(); } }, 'Reset features')]; }
    if (pinned()) k.unshift(h('p', {}, 'The hair is pinned back while you work on the face.'));
    body.replaceChildren(...k); body.scrollTop = 0;
  };
  const bar = h('div', { class: 'chips', role: 'group', 'aria-label': 'What to change' }, tabs.map(t => h('button', { class: 'chip', 'aria-pressed': t === avTab, onclick: e => { avTab = t; for (const b of bar.children) b.setAttribute('aria-pressed', b === e.target); fill(); } }, t)));
  panel.replaceChildren(head(state.people.length > 1 ? cur().name : 'Your avatar', h('button', { class: 'btn small', onclick: () => { const r = (l, v) => l[Math.random() * l.length | 0], old = structuredClone(a); Object.assign(a, { gender: r([0, 0, 1, 1, .5]), height: 155 + Math.random() * 32 | 0, build: +(Math.random() * 2 - .8).toFixed(2), muscle: +(Math.random() * 1.3 - .4).toFixed(2), figure: Object.fromEntries(PARTS.map(([p]) => [p, +(Math.random() * 1.2 - .6).toFixed(2)])), shape: r(FACE_SHAPES), skin: r(Object.values(SKINS).slice(0, 11)), hair: r(HAIRS)[0], hairColor: r(Object.values(HAIR_COLORS)), browColor: null, beard: null, beardColor: null, eyes: r(Object.values(EYES))[0], brows: 'eyebrow' + String(1 + Math.random() * 12 | 0).padStart(3, '0'), face: Object.fromEntries(Object.values(FEATURES).flat().filter(f => f[0] !== 'earPoint').map(f => [f[0], +(Math.random() * 1.1 - .55).toFixed(2)])) }); if (a.gender > .4 && Math.random() < .5) a.beard = r(BEARD_STYLES)[0]; refresh(); drawAvatar(); toast('A whole new look.', 'Undo', () => { state.av = old; refresh(); drawAvatar(); }); } }, 'Random')), bar, body); fill(); bar.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// ---------------------------------------------------------------- sync with GitHub
// The connection (repository, person, token) stays on this device under its own key, and never goes into the shared file.
const SYNC_KEY = 'szafa.sync', SYNC_REPO = 'gchrupala/app-data', SYNC_DELAY = 8000;
const readKey = k => { try { const c = JSON.parse(localStorage.getItem(k)); return c?.repo && c?.token ? c : null; } catch { return null; } };
let link = readKey(SYNC_KEY), syncing = false, syncAgain = false, syncT = 0;
const keepLink = () => { try { link ? localStorage.setItem(SYNC_KEY, JSON.stringify(link)) : localStorage.removeItem(SYNC_KEY); } catch { /* then it lasts until the page closes */ } };
const remoteFor = c => gitHubRemote({ repo: c.repo, token: c.token, path: syncPath(c.person) });
function scheduleSync(ms = SYNC_DELAY) { if (!link) return; clearTimeout(syncT); syncT = setTimeout(syncNow, ms); }
function localDoc() {
  const d = { ...emptyDoc(), designs: state.mine.map(m => ({ id: m.id, at: state.ats[m.id] || 1, design: m })), people: state.people.filter(p => p.at).map(p => ({ id: p.id, at: p.at, value: valueOf(p) })), gone: { ...state.gone } }; return structuredClone(d);
}
function applyDoc(d) { // clothes from a newer version that this one cannot sew stay in the file, unseen
  const mine = d.designs.filter(x => CUTS[x.design.cut]), mode = app.dataset.mode, ids = l => JSON.stringify(l.map(m => [m.id, state.ats[m.id]])), was = ids(state.mine), me = cur(), met = state.people.map(p => p.id + p.at).join();
  state.ats = Object.fromEntries(mine.map(x => [x.id, x.at])); state.mine = mine.map(x => x.design); state.gone = d.gone; const shelf = was !== ids(state.mine);
  // Unchanged avatars keep their object, because open controls hold on to it. One nobody has touched gives way to real ones.
  const now = d.people.map(x => state.people.find(p => p.id === x.id && p.at === x.at) || whole({ ...x.value, id: x.id, at: x.at }));
  state.people = now.length ? now : me.at ? [person()] : [me]; if (!state.people.some(p => p.id === state.who)) state.who = state.people[0].id;
  const moved = cur() !== me; remember(); store(); if (moved) pendingBuild = true;
  if (mode === 'home' && moved) drawDock(); if (mode === 'avatar' && (moved || (avTab === ALL && met !== state.people.map(p => p.id + p.at).join()))) drawAvatar(); if (mode === 'wardrobe' && (moved || shelf)) { drawWorn(); drawShelf(); }
}
async function syncNow() {
  const c = link; if (!c) return; if (syncing) { syncAgain = true; return; }
  clearTimeout(syncT); syncT = 0; syncing = true; markSync(); let got;
  try { await syncOnce({ remote: remoteFor(c), getLocal: localDoc, apply: d => { if (link?.token !== c.token || link.person !== c.person || link.repo !== c.repo) throw new SyncError('stopped'); applyDoc(d); } }); got = { last: Date.now(), error: null, offline: false }; }
  catch (e) { if (!e?.kind) console.error(e); got = e?.kind === 'network' ? { offline: true } : { error: e?.kind ?? 'bad' }; } // offline is not an error: it tries again later
  syncing = false; if (link === c) { link = { ...c, ...got }; keepLink(); } markSync(); if (syncAgain) { syncAgain = false; scheduleSync(1000); }
}
const SYNC_SAYS = {
  repo: 'Write the repository as owner/name, for example jan/app-data.', person: 'Write a name. It decides the folder in the repository.', token: 'Paste a token.',
  auth: 'GitHub did not accept the token. It may have expired: make a new one and connect again.', forbidden: 'The token may not write to this repository. It needs Contents: Read and write. GitHub also answers this way when it gets too many requests.',
  notFound: 'There is no such repository, or the token has no access to it.', public: 'That repository is public. Use a private one.', conflict: 'The file kept changing while I was saving. Try again.',
  network: 'I can’t reach GitHub from here. Check your connection.', newer: 'The file was written by a newer Szafa. Reload this page to update.', bad: 'Sync did not work. The file in the repository may be damaged.',
};
function markSync() { const b = $('#sync'); b.dataset.on = !link ? 'off' : link.error ? 'bad' : syncing ? 'busy' : 'ok'; b.setAttribute('aria-label', !link ? 'Sync between devices' : link.error ? 'Sync needs attention' : 'Sync is on'); b.title = b.getAttribute('aria-label'); if (link && app.dataset.mode === 'sync') drawSync(); }
function drawSync() {
  const a = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t), say = k => h('p', { class: 'oops', role: 'alert' }, k ? SYNC_SAYS[k] || SYNC_SAYS.bad : ''); let body;
  if (link) {
    const now = syncing ? 'Syncing…' : link.error ? '' : link.offline ? 'Offline. I’ll try again when you’re connected.' : link.last ? `Last synced ${new Date(link.last).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.` : '';
    body = [h('p', {}, 'Connected to ', h('b', {}, `${link.repo}/${syncPath(link.person)}`), '. Changes are sent a few seconds after you make them.'), now && h('p', { role: 'status' }, now), link.error && say(link.error),
      h('div', { class: 'row' }, h('button', { class: 'btn main', id: 'sync-now', disabled: syncing, onclick: syncNow }, 'Sync now'), h('button', { class: 'btn', id: 'sync-off', onclick: () => ask('Disconnect this device? Your clothes stay here and in the repository.', 'Disconnect', () => { link = null; keepLink(); clearTimeout(syncT); markSync(); drawSync(); }) }, 'Disconnect'))];
  } else {
    // The other apps on this address keep the same kind of connection: offer it.
    const key = ['przepisy:sync', 'doczytania:sync', 'myo:sync', 'max-backup'].find(readKey), from = key && readKey(key), inp = (id, label, more) => { const i = h('input', { id, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', ...more }); return h('label', { class: 'named' }, h('span', {}, label), i); };
    const err = h('div', {}), btn = h('button', { class: 'btn main', type: 'submit' }, 'Connect');
    const form = h('form', { class: 'stack', id: 'sync-form', novalidate: true, onsubmit: async e => {
      e.preventDefault(); const c = { repo: parseRepo($('#sync-repo').value), person: parsePerson($('#sync-person').value), token: $('#sync-token').value.trim() }, miss = ['repo', 'person', 'token'].find(k => !c[k]); if (miss) return err.replaceChildren(say(miss));
      btn.disabled = true; btn.textContent = 'Connecting…'; err.replaceChildren();
      try { await remoteFor(c).checkRepo(); if (!form.isConnected) return; link = c; keepLink(); drawSync(); await syncNow(); } catch (x) { btn.disabled = false; btn.textContent = 'Connect'; err.replaceChildren(say(x?.kind ?? 'bad')); }
    } }, from && h('p', { class: 'hint' }, 'Filled in from another of your apps on this device. Check the name.'), inp('sync-repo', 'Repository', { value: from?.repo || SYNC_REPO }), inp('sync-person', 'Name', { value: from?.person || '', placeholder: 'e.g. Ola' }), inp('sync-token', 'Token', { type: 'password', value: from?.token || '', placeholder: 'github_pat_…' }), err, btn);
    body = [h('p', {}, 'Keep your designs, avatars and outfits in a private GitHub repository, and every device connected with the same name will have them.'),
      h('ol', {}, h('li', {}, 'Use your private repository, or ', a('https://github.com/new?name=app-data&visibility=private', 'make one'), '.'), h('li', {}, a('https://github.com/settings/personal-access-tokens/new?name=Szafa&description=Szafa+sync&expires_in=366&contents=write', 'Make a token'), ' for only that repository, with Contents: Read and write. One from your other apps works too.'), h('li', {}, 'Fill this in. Each person needs their own name, because everything on this device joins that person’s wardrobe.')), form];
  }
  panel.replaceChildren(head('Sync'), h('div', { class: 'form sync' }, body));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden || syncT) syncNow(); }); // fetch on return, send before leaving
window.addEventListener('online', () => syncNow());

// ---------------------------------------------------------------- Narcyz talks
let hush = 0, spoke = 0, news = null; // news: what happened away from the room, for him to remark on
/** Narcyz says something in the room. On his own account he speaks now and then; when tapped, always. */
function say(kind, asked = false) {
  if (!asked && Date.now() - spoke < 5000) return; spoke = Date.now(); const q = $('#quip'), text = line(kind, state.worn);
  q.replaceChildren(h('span', {}, text), ...(asked ? [h('button', { class: 'btn small', onclick: () => { quiet(); tour(1); } }, 'Show me around')] : [])); q.hidden = false; clearTimeout(hush); hush = setTimeout(quiet, asked ? 12000 : 3500 + text.length * 60);
}
function quiet() { clearTimeout(hush); $('#quip').hidden = true; }
const TOUR = [
  { h: 'I am Narcyz!', p: 'The handsome cat. This is Szafa. You dress someone up and make the clothes yourself, and I make the room look good.', next: 'Show me around' },
  { at: 'go-avatar', h: 'A mirror! My favourite', p: 'When I am not using it, tap it to change your avatar: hair, face shape, skin colour, gender and height. Keep as many avatars as you like. There is only one of me.', next: 'Next' },
  { at: 'go-wardrobe', h: 'This is the wardrobe', p: `${ITEMS.length} pieces to try on, and ${SETS.length} ready outfits and costumes. Tap one to put it on, tap again to take it off. I look perfect in none of them, and in all of them.`, next: 'Next' },
  { at: 'go-editor', h: 'This is the sewing table', p: 'Pick a garment, then paint it, draw on it, add patterns, stickers or words. When you’re done I sew it up neatly and hang it in your wardrobe. A portrait of me is always a good pattern.', next: 'Next' },
  { h: 'You may begin', p: 'Drag your avatar to turn them round, and scroll or pinch to look closer. Tap my face whenever you want to hear me speak. You will.', next: 'Start' },
];
let step = 0;
function tour(i = 0) {
  step = i; const t = i || !state.toured ? TOUR[i] : { ...TOUR[0], h: 'It is me, Narcyz!', p: line('hello') }, box = $('#tour'), first = box.hidden; box.hidden = false; app.dataset.tour = t.at || 'all'; for (const b of document.querySelectorAll('.place')) b.classList.toggle('lit', b.id === t.at);
  const text = h('div', { class: 'bubble' }, h('h1', { tabindex: -1 }, t.h), h('p', {}, t.p), h('div', { class: 'row' }, h('span', { class: 'dots', role: 'img', 'aria-label': `Step ${i + 1} of ${TOUR.length}` }, TOUR.map((_, j) => h('i', { class: j === i ? 'on' : '' }))), i > 0 ? h('button', { class: 'btn', onclick: () => tour(i - 1) }, 'Back') : h('button', { class: 'btn', onclick: endTour }, 'Skip'), h('button', { class: 'btn main', onclick: () => i + 1 < TOUR.length ? tour(i + 1) : endTour() }, t.next)));
  if (first) box.replaceChildren(h('div', { class: 'guide', html: cat() }), text); else box.querySelector('.bubble').replaceWith(text); text.querySelector('.main').focus({ preventScroll: true });
}
function endTour() { $('#tour').hidden = true; delete app.dataset.tour; for (const b of document.querySelectorAll('.place')) b.classList.remove('lit'); state.toured = true; save(); $('#help').focus({ preventScroll: true }); }

// ---------------------------------------------------------------- start
const studio = new Studio($('#studio'), {
  show, repaint: d => { const ok = doll.repaint(d); dirty = true; return ok; }, part: d => doll.parts?.[d.id], build: () => { pendingBuild = false; rebuild(); }, turn: a => yawTo = a, enter: () => go('studio'), leave: to => { go(to || 'home'); },
  async thumbURL(d) { try { return await thumbURL(d); } catch (e) { console.warn(e); rebuild(); R.render(scene, cam); return canvas.toDataURL('image/webp', .6); } }, // no room for a second 3D picture: use the big one
  save(d, put) { news = 'saved'; state.mine = [d, ...state.mine.filter(m => m.id !== d.id)]; state.ats[d.id] = after(Math.max(state.ats[d.id] || 0, state.gone[d.id] || 0)); delete state.gone[d.id]; others(d.id, l => l.map(w => w.id === d.id ? structuredClone(d) : w)); scheduleSync(); if (put) state.worn = putOn(state.worn.filter(w => w.id !== d.id), d); else state.worn = state.worn.map(w => w.id === d.id ? structuredClone(d) : w); state.cat = 'mine'; query = ''; save(); },
  count: () => state.mine.length,
});
async function start(kept) {
  state = makeState(kept?.people ? kept : kept?.av ? upgrade(kept) : load()); state.people = state.people.map(whole); remember();
  for (const [id, art] of [['go-wardrobe', wardrobe], ['go-avatar', mirror], ['go-editor', table]]) $(`#${id} .art`).innerHTML = art();
  $('#help').innerHTML = cat(); $('#help').onclick = () => say('tap', true); $('#go-wardrobe').onclick = () => go('wardrobe'); $('#go-avatar').onclick = () => { avTab = ALL; go('avatar'); }; $('#go-editor').onclick = () => studio.open(); $('#sync').innerHTML = icon.sync; $('#sync').onclick = () => go('sync'); markSync();
  const room = on => { for (const q of ['#places', '#sync', '#help']) $(q).inert = !on; }; room(false); // nothing to open until the avatar is there
  R = await openGraphics(); if (!R) return trouble('This device isn’t letting Szafa use 3D graphics right now. Close other apps, restart the device and try again. Updating Chrome can help too.', why);
  try { initStage(); go('home'); room(true); } catch (e) { console.error(e); return trouble('Something went wrong while setting up the room.', e.message); }
  syncNow(); if (!kept) tour(); else say('hello'); // Narcyz is always the first thing you see
  document.fonts?.load('20px "Permanent Marker"').then(() => 0);
  Promise.all(['900 20px "Archivo Black"', '700 20px Fredoka', '700 20px Pacifico', '400 20px "Permanent Marker"'].map(f => document.fonts.load(f, 'aZż'))).then(() => pendingBuild = true, () => 0);
}
// Chrome offers installation through this event; the button appears only when it is possible.
let offer = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('#install').hidden = false; });
window.addEventListener('appinstalled', () => { offer = null; $('#install').hidden = true; navigator.storage?.persist?.().catch(() => 0); });
$('#install').onclick = async () => { const o = offer; if (!o) return; offer = null; $('#install').hidden = true; await o.prompt(); };
try { navigator.serviceWorker?.register('sw.js').catch(e => console.info('Offline copy unavailable:', e.message)); } catch { /* not allowed in an embedded page */ }
window.claude?.hot?.snapshot?.(() => state);
window.claude?.hot?.ready ? window.claude.hot.ready(d => start(d)) : start(window.claude?.hot?.data);
if (/[?&]test/.test(location.search)) window.szafa = { get state() { return state; }, get doll() { return doll; }, studio, go };
