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

// Los avisos para publicar y los mensajes a compradores tampoco la llevan, aunque este escrita en el modelo, la version o la
// descripcion. Ni dicen de quien es el auto.
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
globalThis.location = new URL('https://engel.prueba/crm');
const N = await import('../web/js/negocio.js');
const auto = { id: 'a1', tipo: 'auto', dominio: 'AB123CD', marca: 'Toyota', modelo: 'Corolla AB123CD', version: 'XEI patente AB 123 CD', anio: 2019, km: 62000, color: 'Gris', combustible: 'Nafta', transmision: 'Manual',
  descripcion: 'Único dueño. Dominio AB-123-CD. Service al día.', precio: 18500, moneda: 'USD', publicado: true, tenencia: 'consigna', titular: 'Dueño Secreto', consignante_contacto: '11 2222 3333' };
const oferta = { id: 'o1', tipo: 'vende', nombre: 'Dueño Secreto', telefono: '11 2222 3333', v_tipo: 'auto', v_marca: 'Toyota', v_modelo: 'Corolla', v_version: 'XEI AB123CD', v_anio: 2019, v_km: 62000, v_precio: 12345, v_moneda: 'USD' };
const textos = { tituloPublicacion: [auto], textoMercadoLibre: [auto], textoMarketplace: [auto], textoParaInteresado: [{ nombre: 'Ana Prueba' }, [auto]], textoSeguimiento: [{ nombre: 'Ana Prueba' }, auto], textoCompradorOferta: [{ nombre: 'Ana Prueba' }, oferta] };
for (const [fn, args] of Object.entries(textos)) {
  const t = N[fn](...args);
  assert.match(t, /Toyota Corolla/, fn);
  assert.doesNotMatch(t, /AB[^a-z0-9]*123[^a-z0-9]*CD|Secreto|2222|12\.?345/i, `${fn}: ${t}`);
}
console.log(`PATENTES OK (${casos.length} casos y ${Object.keys(textos).length} textos para compradores)`);
