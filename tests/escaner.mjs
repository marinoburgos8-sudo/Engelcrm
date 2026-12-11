// Escaner de papeles: deteccion de la hoja, enderezado y PDF. Uso: node tests/escaner.mjs
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { detectarHoja, homografia, aplicarH, medidaHoja, enderezar, filtroDocumento, pdfDeJpegs } = await import('../web/js/escaner.js');

// Foto de prueba: mesa oscura con un papel claro torcido
const W = 240, H = 180;
const hoja = [[50, 30], [190, 45], [180, 160], [35, 140]];
const adentro = (x, y, q) => {
  let si = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [xi, yi] = q[i], [xj, yj] = q[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) si = !si;
  }
  return si;
};
const gris = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) gris[y * W + x] = adentro(x + 0.5, y + 0.5, hoja) ? 225 + ((x * 7 + y * 3) % 20) : 40 + ((x + y) % 15);

const q = detectarHoja(gris, W, H);
q.forEach((p, i) => assert.ok(Math.hypot(p[0] - hoja[i][0], p[1] - hoja[i][1]) < 4, `esquina ${i}: ${p} en vez de ${hoja[i]}`));

// Sin papel claro (todo parejo): esquinas por defecto, un poco adentro
const parejo = detectarHoja(new Uint8Array(W * H).fill(120), W, H);
assert.deepEqual(parejo.map(p => p.map(Math.round)), [[14, 11], [226, 11], [226, 169], [14, 169]]);

// Homografia: lleva cada esquina a su lugar
const rect = [[0, 0], [100, 0], [100, 140], [0, 140]];
const Hm = homografia(rect, hoja);
rect.forEach((p, i) => { const r = aplicarH(Hm, ...p); assert.ok(Math.hypot(r[0] - hoja[i][0], r[1] - hoja[i][1]) < 1e-6); });

// Enderezar: todo lo que sale es papel (claro), nada de mesa
const rgba = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < gris.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = gris[i]; rgba[i * 4 + 3] = 255; }
const [ancho, alto] = medidaHoja(q);
assert.ok(Math.abs(ancho - 146) <= 3 && Math.abs(alto - 115) <= 3, `medida ${ancho}x${alto}`);
const plano = enderezar(rgba, W, H, q, ancho, alto);
let oscuros = 0;
for (let i = 0; i < plano.length; i += 4) if (plano[i] < 150) oscuros++;
assert.ok(oscuros / (ancho * alto) < 0.03, `quedo mesa en la hoja: ${oscuros}`);

// Modo documento: el papel queda blanco y la letra negra
const doc = new Uint8ClampedArray([200, 190, 180, 255, 60, 60, 70, 255, 205, 200, 190, 255, 210, 205, 200, 255]);
filtroDocumento(doc);
assert.equal(doc[0], doc[1]);
assert.ok(doc[0] > 200 && doc[4] < 20, `filtro: ${[...doc]}`);

// PDF: se abre con pdf.js y tiene una pagina por imagen
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const pdf = pdfDeJpegs([{ jpeg, ancho: 100, alto: 140 }, { jpeg, ancho: 200, alto: 100 }]);
globalThis.pdfjsWorker ??= await import('../web/vendor/pdfjs-worker-4.10.38.min.js');
const lib = await import('../web/vendor/pdfjs-4.10.38.min.js');
const avisos = console.log;
console.log = () => {};
const docPdf = await lib.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()), isEvalSupported: false, verbosity: 0 }).promise;
console.log = avisos;
assert.equal(docPdf.numPages, 2);
assert.deepEqual((await docPdf.getPage(1)).view.map(Math.round), [0, 0, 595, 833]);
assert.deepEqual((await docPdf.getPage(2)).view.map(Math.round), [0, 0, 595, 298]);

console.log('ESCANER OK');
