// Prepara la carpeta "dist" que publica Cloudflare Pages.
// Copia web/ y escribe version.json (las pestañas abiertas se recargan solas
// cuando cambia).
import { cpSync, rmSync, writeFileSync } from 'node:fs';

const version = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || String(Date.now());
rmSync('dist', { recursive: true, force: true });
cpSync('web', 'dist', { recursive: true });
writeFileSync('dist/version.json', JSON.stringify({ version, fecha: new Date().toISOString() }));
console.log(`Listo: dist/ (version ${version.slice(0, 8)})`);
