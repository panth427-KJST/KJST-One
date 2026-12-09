// ============================================================
//  stamp-version.mjs — ใส่เลขเวอร์ชันให้ไฟล์ JS/CSS ก่อนขึ้น GitHub Pages (กันมือถือใช้ไฟล์เก่าจากแคชปนกับไฟล์ใหม่)
//  ใช้ใน .github/workflows/pages.yml: node tools/stamp-version.mjs <เวอร์ชัน>
//  - css/*.css และ js/app.js ใน index.html → ?v=<เวอร์ชัน>
//  - import map: ทุกไฟล์ใน js/ (รวม js/modules/) → ?v=<เวอร์ชัน> เพื่อให้ import './x.js' ได้ไฟล์ชุดเดียวกันเสมอ
//  ไม่แก้ไฟล์ใน repo (แก้เฉพาะสำเนาบนเครื่อง Actions) · เปิดเว็บในเครื่องตามปกติได้โดยไม่ต้องรันสคริปต์นี้
// ============================================================
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const V = (process.argv[2] || Date.now().toString(36)).slice(0, 12);
const WEB = new URL('../web/', import.meta.url).pathname;
const files = [];
(function walk(d) {
  readdirSync(d).forEach(f => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); });
})(join(WEB, 'js'));

const imports = {};
files.forEach(p => { const rel = './' + relative(WEB, p).split('\\').join('/'); imports[rel] = rel + '?v=' + V; });
const map = `<script type="importmap">${JSON.stringify({ imports })}</script>`;

let html = readFileSync(join(WEB, 'index.html'), 'utf8');
if (!html.includes('<!-- IMPORTMAP -->')) throw new Error('index.html ไม่มี <!-- IMPORTMAP -->');
html = html.replace('<!-- IMPORTMAP -->', map)
  .replace(/href="(css\/[\w.-]+\.css)(\?v=[^"]*)?"/g, `href="$1?v=${V}"`)
  .replace(/src="js\/app\.js(\?v=[^"]*)?"/, `src="js/app.js?v=${V}"`);
writeFileSync(join(WEB, 'index.html'), html);
console.log(`stamped v=${V}: ${files.length} JS files + CSS`);
