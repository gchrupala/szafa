// Renders the wardrobe pictures into assets/thumbs/*.webp. Usage: node tools/build_thumbs.mjs [sheet ...]   (needs Playwright)
// Run it again after changing js/catalog.js or how clothes are drawn.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright'), root = path.resolve(import.meta.dirname, '..');
const mt = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => fs.readFile(path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]))), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': mt[path.extname(q.url)] || 'application/octet-stream' }); r.end(b); }));
await new Promise(r => srv.listen(0, r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async () => { const p = await b.newPage(); p.on('pageerror', e => { console.error(e.message); process.exit(1); }); p.on('console', m => m.type() === 'warning' && /extra/.test(m.text()) && console.log(m.text())); await p.goto(`http://localhost:${srv.address().port}/tools/thumbs.html`); await p.waitForFunction('window.ready'); return p; };
const first = await open(), size = await first.evaluate('size'), want = process.argv.slice(2), todo = Object.keys(size).filter(n => !want.length || want.includes(n)).sort((a, b) => size[b] - size[a]);
fs.mkdirSync(path.join(root, 'assets/thumbs'), { recursive: true });
await Promise.all([first, ...Array(3).fill(0).map(open)].map(async p => { p = await p; for (let n; n = todo.shift();) { const d = await p.evaluate(n => sheet(n), n); fs.writeFileSync(path.join(root, `assets/thumbs/${n}.webp`), Buffer.from(d, 'base64')); console.log(n, size[n], d.length * .75 / 1024 | 0, 'KB'); } }));
await b.close(); srv.close();
