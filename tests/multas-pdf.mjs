// Lectura de informes de multas (sin navegador). Uso: node tests/multas-pdf.mjs
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { leerMultas, planCarga, detallesDe, dominioDeNombre, CABA, NACION, PBA } = await import('../web/js/multas-pdf.js');

const resumen = r => r.grupos.map(g => `${g.dominio}|${g.jurisdiccion}|${g.cantidad}`).sort();

// 1) Informe de la Provincia: actas con el partido en cada renglon
let r = leerMultas([
  'GOBIERNO DE LA PROVINCIA DE BUENOS AIRES',
  'Consulta de infracciones   Fecha de emisión: 10/12/2026',
  'Dominio: AB 123 CD',
  'Nro de Acta   Fecha   Municipio   Lugar   Importe',
  'Acta 0012345678   03/05/2025   Pilar   Ruta 8 km 50 - exceso de velocidad 120 KMH   $ 85.400,00',
  'Acta 0012345679   04/06/2025   Pilar   Panamericana ramal Pilar   $ 85.400,00',
  'Acta 0099999999   15/07/2025   La Matanza   Av. General Paz y Rivadavia - semáforo   $ 120.000,00',
]);
assert.deepEqual(resumen(r), ['AB123CD|La Matanza|1', 'AB123CD|Pilar|2']);
const pilar = r.grupos.find(g => g.jurisdiccion === 'Pilar');
assert.equal(pilar.total, 170800);
assert.deepEqual([pilar.actas[0].nro, pilar.actas[0].fecha, pilar.actas[0].monto], ['0012345678', '03/05/2025', '$85.400,00']);
assert.match(detallesDe(pilar, 'multas.pdf', new Date(2026, 11, 10)), /^Leído del PDF "multas.pdf" el 10\/12\/2026: 2 actas, total \$ 170\.800\.\n- Acta 0012345678 · 03\/05\/2025 · \$85\.400,00/);

// 2) Informe de la Ciudad: sin jurisdiccion en cada renglon, vale la del encabezado. "Av. General Paz" no es el partido
r = leerMultas([
  'Gobierno de la Ciudad Autónoma de Buenos Aires',
  'Informe de infracciones - Patente AC456HJ',
  'Acta Q12345678   12/03/2026   Av. General Paz y Av. del Libertador - mal estacionado   $ 45.000',
  'Acta Q12345679   13/03/2026   Av. Rivadavia 5000 - luz roja   $ 90.000',
]);
assert.deepEqual(resumen(r), [`AC456HJ|${CABA}|2`]);

// 3) Informe con secciones por jurisdiccion (titulo y despues las actas), varios dominios
r = leerMultas([
  'Informe de deuda de infracciones',
  'Dominio: AE123FG',
  'Jurisdicción: Agencia Nacional de Seguridad Vial',
  '01/02/2026   Ruta Nacional 3 km 100   velocidad   $ 30.000,00',
  'Municipio: Tigre',
  '05/02/2026   Acceso Tigre - estacionamiento   $ 12.000,00',
  'Dominio: KJH789',
  'Juzgado de Faltas de San Isidro',
  '10/03/2026   Acta 7788990   $ 50.000,00',
]);
assert.deepEqual(resumen(r), [`AE123FG|${NACION}|1`, 'AE123FG|Tigre|1', 'KJH789|San Isidro|1']);

// 4) Tabla de resumen: Jurisdiccion | Cantidad (sin actas)
r = leerMultas([
  'Dominio AB987CD',
  'Jurisdicción   Cantidad   Importe',
  'Lomas de Zamora   3   $ 150.000,00',
  'Córdoba   1   $ 40.000,00',
]);
assert.deepEqual(resumen(r), ['AB987CD|Córdoba|1', 'AB987CD|Lomas de Zamora|3']);

// 5) Sin multas, sin texto (escaneo), dominio por defecto y actas repetidas en dos paginas
assert.equal(leerMultas(['Dominio: AB123CD', 'El dominio no registra infracciones a la fecha 10/12/2026']).sinMultas, true);
assert.equal(leerMultas(['', ' ']).sinTexto, true);
r = leerMultas([
  'Provincia de Buenos Aires',
  'Acta 555666777   01/01/2026   Quilmes   $ 10.000,00',
  'Acta 555666777   01/01/2026   Quilmes   $ 10.000,00',
  'Acta 555666778   02/01/2026   Mar del Plata   $ 10.000,00',
], { dominio: 'aa 111 bb' });
assert.deepEqual(resumen(r), ['AA111BB|General Pueyrredón|1', 'AA111BB|Quilmes|1']);
// Nombres extra (los de Ajustes / ya cargados)
r = leerMultas(['Municipalidad de Funes (Santa Fe)', 'Acta 123456   01/01/2026   $ 5.000,00'], { dominio: 'AB123CD', jurisdicciones: ['Funes'] });
assert.deepEqual(resumen(r), ['AB123CD|Funes|1']);
// Sin ninguna pista de jurisdiccion
r = leerMultas(['Listado', 'Acta 123456   01/01/2026   $ 5.000,00'], { dominio: 'AB123CD' });
assert.deepEqual(resumen(r), ['AB123CD|Sin jurisdicción|1']);
assert.equal(leerMultas([`Provincia de Buenos Aires   Acta 1234567   01/01/2026   $ 1,00`], { dominio: 'AB123CD' }).grupos[0].jurisdiccion, PBA);

// Nombre de archivo -> dominio
assert.equal(dominioDeNombre('AB123CD - multas.pdf'), 'AB123CD');
assert.equal(dominioDeNombre('informe 120 KMH.pdf'), '');

// 6) Carga: actualiza la que ya esta sin resolver (mismo dominio y jurisdiccion) y respeta las notas a mano
const g = { dominio: 'AB123CD', jurisdiccion: 'Pilar', cantidad: 2, actas: [{ nro: '1', fecha: '01/01/2026', monto: '$1' }, { nro: '2', fecha: '02/01/2026', monto: '$1' }], total: 2 };
const plan = planCarga([g, { ...g, jurisdiccion: 'Tigre', cantidad: 1 }], [
  { id: 'x', dominio: 'AB123CD', municipio: 'pilar', cantidad: 1, estado: 'impaga', detalles: 'Leído del PDF "viejo.pdf" el 1/1/2026: 1 acta.\n- Acta 1\n\nLlamó el gestor' },
  { id: 'y', dominio: 'AB123CD', municipio: 'Tigre', cantidad: 4, estado: 'pagada', detalles: '' },
], 'nuevo.pdf', new Date(2026, 11, 10));
assert.equal(plan[0].nuevo, false);
assert.equal(plan[0].fila.id, 'x');
assert.equal(plan[0].fila.cantidad, 2);
assert.match(plan[0].fila.detalles, /^Leído del PDF "nuevo.pdf"[^]*\n\nLlamó el gestor$/);
assert.doesNotMatch(plan[0].fila.detalles, /viejo/);
assert.equal(plan[1].nuevo, true, 'la de Tigre estaba pagada: es nueva');
assert.deepEqual([plan[1].fila.municipio, plan[1].fila.cantidad, plan[1].fila.estado], ['Tigre', 1, 'impaga']);

console.log('MULTAS EN PDF OK');
