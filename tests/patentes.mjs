// La patente no se ve nunca en el catalogo. Uso: node tests/patentes.mjs
// Los mismos casos corren contra la base en supabase/pruebas/pruebas.sql
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ocultarPatente } from '../web/js/patentes.js';

const sql = await readFile(new URL('../supabase/pruebas/pruebas.sql', import.meta.url), 'utf8');
const casos = [...sql.matchAll(/^\s*\('((?:[^']|'')*)', '([^']*)', '((?:[^']|'')*)'\)[,;]? -- patente$/gm)].map(m => m.slice(1).map(x => x.replaceAll("''", "'")));
assert.ok(casos.length >= 20, `se leyeron ${casos.length} casos`);
for (const [texto, dominio, esperado] of casos) assert.equal(ocultarPatente(texto, dominio), esperado, `"${texto}" (${dominio})`);
const js = await readFile(new URL('../web/js/patentes.js', import.meta.url), 'utf8');
const base = await readFile(new URL('../supabase/actualizar.sql', import.meta.url), 'utf8');
const siglas = t => [...t.matchAll(/'([A-Z|]{20,})'/g)].map(m => m[1]).join('');
assert.ok(siglas(js) && siglas(base).includes(siglas(js)), 'las siglas que no son patentes son las mismas en la web y en la base');
console.log(`PATENTES OK (${casos.length} casos)`);
