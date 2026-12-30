// Controles de seguridad del sitio. Uso: node tests/seguridad.mjs
// Falla si alguien (o un cambio sin querer) abre una puerta:
//  - codigo bajado de otros sitios (todo tiene que estar en web/)
//  - bibliotecas copiadas modificadas (se compara su huella)
//  - codigo dentro del HTML (onclick=, <script> sin src, javascript:)
//  - reglas de seguridad (CSP y demas) faltantes o debilitadas
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const WEB = new URL('../web/', import.meta.url).pathname;
const errores = [];
const revisar = (ok, msg) => { if (!ok) errores.push(msg); };

// Huellas de las bibliotecas copiadas (si se actualizan, cambiar aca a proposito)
const HUELLAS = {
  'vendor/supabase-2.58.0.js': '51dc8d065e49983ffb7bd0ccc771df501bc4daec5ce7fe1ec4c4b8ec410350a9',
  'vendor/jszip-3.10.1.min.js': 'acc7e41455a80765b5fd9c7ee1b8078a6d160bbbca455aeae854de65c947d59e',
  // pdf.js de Mozilla (pdfjs-dist 4.10.38, build/pdf.min.mjs y build/pdf.worker.min.mjs): lee los PDF de multas en el navegador
  'vendor/pdfjs-4.10.38.min.js': '27fc2a057a00f92a4334ad06e17dbd7259912954e9fb7f76400bcca5fd190a9c',
  'vendor/pdfjs-worker-4.10.38.min.js': '1baa1844c89c80a5b2797c916e75ab29254be46d8e9cb53cb6364d7aad84be36',
  'fonts/inter-400.woff2': 'dd05e326cf8eac3b55acecf29c842ed73e6e6dd06491cf47f7e8800680ab3e33',
  'fonts/inter-500.woff2': 'b0e7558f4710a1e255b93e3deefe3aebb19f3bb41c150f685a74d3b1a1c79e87',
  'fonts/inter-600.woff2': '62553d159189834af73c9a6264704be5b2bee9a08da66a14768d8e5c6ffd2cdb',
  'fonts/inter-700.woff2': 'aac638f7503cebb084ec494cf00f75f7d8260d50c2f4e7820bccabba09626a3a',
};
for (const [archivo, huella] of Object.entries(HUELLAS)) {
  const h = createHash('sha256').update(await readFile(join(WEB, archivo))).digest('hex');
  revisar(h === huella, `${archivo} fue modificado (huella ${h.slice(0, 12)}…)`);
}
for (const carpeta of ['vendor']) {
  for (const f of await readdir(join(WEB, carpeta))) revisar(`${carpeta}/${f}` in HUELLAS, `${carpeta}/${f} no esta en la lista de bibliotecas revisadas`);
}

async function* archivos(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'vendor') yield* archivos(p); } else yield p;
  }
}
for await (const p of archivos(WEB)) {
  if (!/\.(js|html|css)$/.test(p)) continue;
  const rel = p.slice(WEB.length);
  const txt = await readFile(p, 'utf8');
  revisar(!/\bimport\s*(?:[^'"`]*from\s*)?['"`]https?:/.test(txt) && !/import\(\s*['"`]https?:/.test(txt), `${rel}: importa codigo de otro sitio`);
  revisar(!/<script[^>]+src=["']?https?:/i.test(txt) && !/\.src\s*=\s*['"`]https?:/.test(txt), `${rel}: carga un script de otro sitio`);
  revisar(!/<link[^>]+href=["']https?:[^>]+stylesheet|stylesheet[^>]+href=["']https?:/i.test(txt), `${rel}: carga estilos de otro sitio`);
  revisar(!/\son(click|load|error|change|input|submit|mouseover|focus)=["']/i.test(txt), `${rel}: tiene codigo dentro del HTML (on...=)`);
  revisar(!/href=["']javascript:/i.test(txt), `${rel}: link javascript:`);
  revisar(!/\beval\(|new Function\(/.test(txt), `${rel}: usa eval / new Function`);
  // Los iPhone con iOS anterior a 16.4 no entienden "(?<!" ni "(?<=": con una sola, la pagina no abre
  if (rel.endsWith('.js')) revisar(!/\(\?<[!=]/.test(txt), `${rel}: usa una expresion que los iPhone viejos no entienden`);
  if (rel.endsWith('.html')) revisar(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(txt), `${rel}: tiene un <script> con codigo adentro`);
  if (/\.(js|html)$/.test(rel)) revisar(!/\sstyle=["']/.test(txt), `${rel}: tiene style="..." (lo bloquea la politica de seguridad; usar una clase)`);
}

const headers = await readFile(join(WEB, '_headers'), 'utf8');
const csp = headers.match(/^\s+Content-Security-Policy: (.*)$/m)?.[1] || '';
const dir = n => (csp.match(new RegExp(`(?:^|;\\s*)${n} ([^;]*)`)) || [])[1]?.trim();
revisar(!!csp, 'falta Content-Security-Policy');
revisar(dir('default-src') === "'none'", "default-src tiene que ser 'none'");
revisar(dir('script-src') === "'self'", "script-src tiene que ser solo 'self'");
revisar(!/unsafe-inline|unsafe-eval|\*/.test(csp), 'la CSP no puede tener unsafe-inline, unsafe-eval ni comodines');
revisar(dir('frame-ancestors') === "'none'", "frame-ancestors tiene que ser 'none'");
revisar(dir('object-src') === "'none'" && dir('base-uri') === "'none'", 'object-src y base-uri tienen que ser none');
for (const h of ['Strict-Transport-Security', 'X-Content-Type-Options: nosniff', 'X-Frame-Options: DENY', 'Referrer-Policy', 'Permissions-Policy', 'Cross-Origin-Opener-Policy: same-origin']) {
  revisar(headers.includes(h), `falta el encabezado ${h}`);
}

// La direccion pelada (y cualquiera que no existe) es el catalogo de los clientes: el CRM esta aparte, en /crm
const existe = f => readFile(join(WEB, f), 'utf8').then(t => t, () => '');
revisar(!await existe('index.html'), 'web/index.html no tiene que existir: la direccion pelada mostraria esa pagina');
revisar(/^\/ \/catalogo 302$/m.test(await existe('_redirects')), '_redirects: "/" tiene que llevar al catalogo');
revisar(!!await existe('404.html'), 'falta 404.html (sin el, una direccion equivocada mostraria otra pagina)');
revisar(/^\/crm\n(?: .*\n)*? {2}X-Robots-Tag: noindex/m.test(headers), '_headers: /crm no tiene que salir en los buscadores');
for (const f of ['catalogo.html', '404.html', 'js/catalogo-publico.js']) revisar(!/crm\.html|href="\/?crm/.test(await existe(f)), `${f}: el catalogo no tiene que llevar al CRM`);

// La clave de la base que va en la web tiene que ser la PUBLICA (nunca la secreta)
const config = await readFile(join(WEB, 'js/config.js'), 'utf8');
const clave = config.match(/SUPABASE_ANON_KEY = '([^']*)'/)?.[1] ?? '';
const rolJWT = () => { try { return JSON.parse(Buffer.from(clave.split('.')[1], 'base64url').toString()).role; } catch { return ''; } };
revisar(!clave || clave.startsWith('sb_publishable_') || rolJWT() === 'anon', 'config.js: la clave de Supabase no es la publica (anon / publishable)');
revisar(!/sb_secret_/.test(config), 'config.js tiene una clave secreta (sb_secret_)');

assert.deepEqual(errores, [], `Problemas de seguridad:\n- ${errores.join('\n- ')}`);
console.log('SEGURIDAD OK');
