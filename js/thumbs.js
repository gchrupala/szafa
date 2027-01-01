// Small pictures of clothes. Ready-made pieces come from pre-rendered sheets (tools/build_thumbs.mjs); own designs are rendered here.
import { Doll, THREE, lightRoom, makeRenderer, texturesReady } from './stage.js';
import { CUTS } from './cuts.js';
import { ITEMS, SETS, CATS } from './catalog.js';

export const TW = 168, TH = 208, COLS = 10;
export const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const place = new Map();
for (const c of CATS) { const L = ITEMS.filter(i => i.cat === c); L.forEach((it, i) => place.set(it.id, [slug(c), i, L.length])); }
SETS.forEach((s, i) => place.set(s.id, ['sets', i, SETS.length]));
/** CSS background for a ready-made piece. */
export function sprite(id) {
  const p = place.get(id); if (!p) return null; const rows = Math.ceil(p[2] / COLS), c = p[1] % COLS, r = p[1] / COLS | 0;
  return { backgroundImage: `url(assets/thumbs/${p[0]}.webp)`, backgroundSize: `${COLS * 100}% ${rows * 100}%`, backgroundPosition: `${c / (COLS - 1) * 100}% ${rows > 1 ? r / (rows - 1) * 100 : 0}%` };
}
const MODEL = { gender: .25, height: 170, skin: '#d9a07c', hair: null, face: {}, brows: null };
const BACK = new Set(['back', 'tail']);
let R, scene, cam, doll;
function setup() {
  if (R) return; const c = document.createElement('canvas'); R = makeRenderer(c, { shadows: false }); R.setPixelRatio(1); R.setSize(TW, TH, false);
  scene = new THREE.Scene(); lightRoom(R, scene); scene.environmentIntensity = .75; cam = new THREE.PerspectiveCamera(20, TW / TH, 1, 300);
}
/** Renders a list of designs and returns the canvas (copy it before the next call). */
export async function render(designs, { av, mannequin = true, rot, box, pose = 'show', texSize = 512 } = {}) {
  setup(); doll?.clear(); doll = new Doll({ texSize, mannequin }); doll.build(av || MODEL, designs, { pose: mannequin ? pose : 'relaxed' }); await texturesReady();
  scene.add(doll.group); const back = designs.length === 1 && BACK.has(CUTS[designs[0].cut].slot); doll.group.rotation.y = rot ?? (back ? 2.65 : -.32); doll.group.updateMatrixWorld(true);
  const b = new THREE.Box3();
  if (box) b.copy(box); else doll.group.traverse(m => { if (m.isMesh && (m.name === 'cloth' || m.name === 'extra' || !mannequin)) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); } });
  const s = b.getSize(new THREE.Vector3()), q = b.getCenter(new THREE.Vector3()), h = Math.max(s.y * 1.1, s.x * 1.1 * TH / TW, 1.1), d = h / 2 / Math.tan(cam.fov * Math.PI / 360) + s.z / 2;
  cam.position.set(q.x, q.y + d * .07, q.z + d); cam.lookAt(q); R.render(scene, cam); scene.remove(doll.group); return R.domElement;
}
export async function thumbURL(designs) { return (await render(Array.isArray(designs) ? designs : [designs])).toDataURL('image/webp', .8); }
