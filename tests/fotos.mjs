// Pruebas de las fotos de varios autos: a que auto va cada carpeta. Uso: node tests/fotos.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { codigoDe, carpetaDe, promptFotos, agruparFotos } = await import('../web/js/fotos-lote.js');

// Dos autos iguales: solo los distingue el codigo
const polo = { marca: 'Volkswagen', modelo: 'Polo', version: '1.0 MSI/Highline', anio: 2021, km: 45000, color: 'Gris', dominio: '' };
const autos = [{ ...polo, id: '00000000-0000-4000-8000-0000000000a1' }, { ...polo, id: '00000000-0000-4000-8000-0000000000a2', km: 0 },
  { id: '00000000-0000-4000-8000-0000000000a3', marca: 'Fiat', modelo: 'Cronos', version: '', anio: 2022, km: 10000, color: 'Rojo', dominio: 'AE123BC' }];
assert.equal(new Set(autos.map(codigoDe)).size, 3);
assert.equal(new Set(Array.from({ length: 5000 }, (_, i) => codigoDe({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }))).size, 5000);
assert.match(carpetaDe(autos[0]), /^engel-[0-9a-f]{8} Volkswagen Polo 1\.0 MSI Highline 2021$/, 'sirve como nombre de carpeta');

const p = promptFotos(autos, 'https://a.example', '');
for (const v of autos) assert.ok(p.includes(`${carpetaDe(v)} → `));
assert.match(p, /45\.000 km, Gris/);
assert.match(p, /Highline 2021, 0 km/);
assert.match(p, /MercadoLibre: https:\/\/a\.example\nMarketplace: \[PEGAR LINK\]/);
assert.ok(!p.includes('AE123BC'), 'la patente no sale en el prompt');

const c = autos.map(codigoDe);
const g = agruparFotos([
  `fotos-engel/${carpetaDe(autos[0])}/10.jpg`, `fotos-engel/${carpetaDe(autos[0])}/2.webp`, `fotos-engel/${carpetaDe(autos[0])}/1.JPG`,
  `fotos-engel/${c[1].toUpperCase()}/01.png`, `${c[1]} 02.jpg`,
  'Cronos rojo AE 123 BC/IMG_1.jpg', 'varios/Hilux blanca/1.jpg', 'varios/Hilux blanca/2.jpg', 'Gol gris (1).jpg', 'Gol gris (2).jpg',
  'fotos-engel/engel-00000000 Otro/1.jpg', 'fotos-engel/lista.txt', '__MACOSX/fotos-engel/._1.jpg', 'fotos-engel/.DS_Store',
].map(ruta => ({ ruta })), autos);
const de = id => g.find(x => x.vehiculo?.id === id)?.fotos.map(f => f.ruta.split('/').pop());
assert.deepEqual(de(autos[0].id), ['1.JPG', '2.webp', '10.jpg'], 'en orden: 1, 2, 10');
assert.equal(de(autos[1].id).length, 2, 'por carpeta o por nombre de archivo, es el mismo auto');
assert.deepEqual(de(autos[2].id), ['IMG_1.jpg'], 'por la patente');
assert.deepEqual(g.filter(x => !x.vehiculo).map(x => [x.nombre, x.fotos.length]).sort(), [['Gol gris', 2], ['Hilux blanca', 2], ['engel-00000000 Otro', 1]].sort());
assert.equal(g.reduce((s, x) => s + x.fotos.length, 0), 11, 'lo que no es foto no entra');
console.log('FOTOS OK');
