// Draws the app icons and writes precache.json, the list of files kept for offline use.
// Usage: node tools/build_pwa.mjs   (icons need Playwright). Run it again after adding or removing files.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { hedgehog } from '../js/art.js';
const root = path.resolve(import.meta.dirname, '..'), { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage();
for (const [name, size, radius, scale] of [['icon-192', 192, 22, 84], ['icon-512', 512, 22, 84], ['maskable-512', 512, 0, 66]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>body{margin:0;background:none}div{width:100vw;height:100vh;border-radius:${radius}%;overflow:hidden;background:linear-gradient(#8cc7ee,#c4e5f8);display:grid;place-items:center}svg{width:${scale}vw;height:${scale * 1.12}vw;overflow:visible}</style><div>${hedgehog()}</div>`);
  await p.screenshot({ path: path.join(root, `assets/icons/${name}.png`), omitBackground: true });
}
await b.close();
const list = ['./'], walk = d => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = d ? d + '/' + e.name : e.name; if (e.isDirectory()) walk(f); else if (!/LICENSE|maskable/.test(f)) list.push(f); } };
for (const d of ['assets', 'js', 'vendor']) walk(d); list.push('fonts.css', 'style.css', 'manifest.webmanifest');
fs.writeFileSync(path.join(root, 'precache.json'), JSON.stringify(list.sort(), null, 1) + '\n'); console.log(list.length, 'files');
