// Genera dist/ para Cloudflare Pages: empaqueta el shell con el SDK de Discord y copia el juego tal cual.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist', MAX_FILES = 19_500, MAX_BYTES = 25 * 1024 * 1024;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'activity'), { recursive: true });

await build({ entryPoints: ['activity/shell.js'], bundle: true, minify: true, format: 'esm', target: 'es2020', outfile: join(OUT, 'activity/shell.js'), logLevel: 'info' });

const copy = (p) => { if (existsSync(p)) cpSync(p, join(OUT, p), { recursive: true }); else console.warn(`[build] aviso: no existe ${p}`); };
for (const p of ['activity.html', 'game.html', 'index.html', '_headers', 'activity/shell.css', 'activity/bridge.js', 'activity/config.js', 'activity/preview.png', 'engine', 'data']) copy(p);
// Recursos del juego. Si no caben en Pages, quita esta línea y sírvelos desde otro sitio (ver README, "Recursos").
if (process.env.UT_SKIP_ASSETS !== '1') copy('undertale-master');

// Límites de Cloudflare Pages (plan gratuito): 20.000 archivos y 25 MiB por archivo.
let files = 0; const big = []; const perDir = {};
(function walk(d, top) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p, top || e.name);
    else { files++; perDir[top || '.'] = (perDir[top || '.'] || 0) + 1; if (statSync(p).size > MAX_BYTES) big.push(p); }
  }
})(OUT);
console.log(`[build] ${files} archivos en ${OUT}/`);
if (big.length) { console.error(`[build] ERROR: superan 25 MiB (límite de Pages):\n  ${big.join('\n  ')}`); process.exit(1); }
if (files > MAX_FILES) {
  console.error(`[build] ERROR: ${files} archivos; el plan gratuito de Pages admite 20.000. Reparto por carpeta:`, perDir);
  console.error('Opciones: UT_SKIP_ASSETS=1 y servir "undertale-master" desde R2/otro host (README), o quitar de la copia lo que el juego no use.');
  process.exit(1);
}
