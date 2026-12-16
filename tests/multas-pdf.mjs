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
assert.deepEqual([pilar.actas[0].nro, pilar.actas[0].fecha, pilar.actas[0].monto], ['0012345678', '03/05/2025', '$ 85.400,00']);
assert.match(detallesDe(pilar, 'multas.pdf', new Date('2026-12-10T15:00:00Z')), /^Leído del PDF "multas.pdf" el 10\/12\/2026: 2 actas, total \$ 170\.800,00\.\n- Acta 0012345678 · 03\/05\/2025 · \$ 85\.400,00/);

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
], 'nuevo.pdf', new Date('2026-12-10T15:00:00Z'));
assert.equal(plan[0].nuevo, false);
assert.equal(plan[0].fila.id, 'x');
assert.equal(plan[0].fila.cantidad, 2);
assert.match(plan[0].fila.detalles, /^Leído del PDF "nuevo.pdf"[^]*\n\nLlamó el gestor$/);
assert.doesNotMatch(plan[0].fila.detalles, /viejo/);
assert.equal(plan[1].nuevo, true, 'la de Tigre estaba pagada: es nueva');
assert.deepEqual([plan[1].fila.municipio, plan[1].fila.cantidad, plan[1].fila.estado], ['Tigre', 1, 'impaga']);

// 7) Informe de Infracciones de SUAT (como viene el PDF real; dominio cambiado)
const fila = (...cs) => ({ texto: cs.map(c => c[1]).join('  '), celdas: cs.map(([x, t]) => ({ x, t })) });
const uno = t => fila([59, t]);
const cab = fila([83, 'Fecha de Infracción'], [160, 'Lugar'], [343, 'Hora'], [394, 'N° de Acta'], [455, 'Código'], [531, 'Importe']);
const frag = t => fila([394, t]);
const suat = [
  fila([208, 'Sistema Unificado de Administraciones Tributarias Subnacionales']), fila([208, 'Informe de Infracciones']),
  fila([208, 'Fecha de Emisión: 10/11/2026']), fila([208, 'Costo de uso: $10620.00']),
  fila([44, 'DOMINIO: AB111CD'], [360, 'Nº CONTROL INTERNO: 10000000']), fila([260, 'INFRACCIONES']),
  uno('Lomas de Zamora'), uno('Pendientes'),
  cab, frag('111111-11-'), fila([83, '2026-07-25'], [160, 'Calle Falsa 123'], [343, '14:38:00'], [455, '120'], [521, '$22.950,00']), frag('2026'),
  cab, frag('111111-11-'), fila([83, '2026-07-25'], [160, 'Calle Falsa 123'], [343, '14:38:00'], [455, '1381'], [517, '$114.060,00']), frag('2026'),
  fila([395, 'Total Lomas de Zamora $137.000,00']),
  uno('CÓDIGO DE INFRACCIONES'), fila([71, '120: no especificada']), fila([71, '1381: (no especificado)']),
  uno('LanusInforme de deuda no válido'), uno('Pendientescomo comprobante de pago'),
  cab, fila([83, '2025-08-29'], [160, '25 de Mayo y Calle Inventada'], [343, '19:23:33'], [394, '00X0000001'], [455, '43'], [517, '$697.200,00']),
  uno('CÓDIGO DE INFRACCIONES'), fila([71, '43: art. 44 inc. 000a2 ley. violacion luz roja']),
  fila([24, 'Dominio: AB111CD'], [576, '1/3']),
  uno('Provincia de Buenos Aires'), uno('Pendientes'),
  cab, fila([83, '2023-10-08'], [160, 'Camino a las Flores 100'], [343, '15:20:36'], [394, '9000000002'], [455, '49'], [517, '$351.000,00']),
  uno('Pagadas'),
  cab, fila([83, '2022-01-01'], [160, 'Ruta 2 km 50'], [343, '10:00:00'], [394, '9000000001'], [455, '49'], [517, '$10.000,00']),
  fila([58, 'JURISDICCIONES CONSULTADAS']), fila([62, 'Buenos Aires: Adolfo Alsina, Avellaneda, Pilar, Tigre']),
  fila([59, 'DEUDA TOTAL REGISTRADA: $1.185.137,00']),
];
r = leerMultas(suat);
assert.deepEqual(resumen(r), ['AB111CD|Lanús|1', 'AB111CD|Lomas de Zamora|1', `AB111CD|${PBA}|1`], 'calle "25 de Mayo" o "las Flores" no es la jurisdicción; las pagadas no cuentan');
const lomas = r.grupos.find(g => g.jurisdiccion === 'Lomas de Zamora');
assert.deepEqual([lomas.actas[0].nro, lomas.actas[0].fecha, lomas.total], ['111111-11-2026', '25/07/2026', 137010], 'misma acta con dos códigos: una acta, se suman los importes');
assert.match(detallesDe(r.grupos.find(g => g.jurisdiccion === 'Lanús'), 'x.pdf'), /- Acta 00X0000001 · 29\/08\/2025 · \$ 697\.200,00 · art\. 44 inc\. 000a2 ley\. violacion luz roja$/);

// 8) Aviso de Deudas de ARBA (patentes): como viene el texto del PDF real
const arbaLineas = deuda => [
  'Aviso de Deudas', 'Hoja 1', 'Deuda actualizada al: 13/11/2026', 'AUTOMOTOR',
  'Nº de Identificación: AB-111-CD  Valuación Fiscal: $ ****10.000.000', 'Base Imponible: ****9.500.000',
  'MARCA: XX00000 - MARCA  MODELO: MODELO DE EJEMPLO - 2018  CATEGORIA: 4 INCISO: A',
  `Total Adeudado:  (A+B+C+D+E+F+G+H)  *********${deuda ? '45.000,50' : '0,00'}*`,
  'Total a incluir en plan de pago vigente (A+B+C):  $',
  `Períodos adeudados  (A)  $${deuda ? '  ****40.000,00' : ''}`, 'Planes de pago caducos  (B)  $',
  `Multas adeudadas  (C)  $${deuda ? '  ****5.000,50' : ''}`, 'Otros conceptos',
  'Infórmese acerca de los medios de pago a través de nuestro sitio web www.arba.gov.ar',
  'Fecha: 13/11/2026 Hora: 14:02  Oficina:  Operador: WEB  Terminal: WEB',
];
r = leerMultas(arbaLineas(false));
assert.deepEqual([r.arba.dominio, r.arba.fecha, r.arba.total, r.sinMultas], ['AB111CD', '13/11/2026', 0, true]);
assert.deepEqual(planCarga(r.grupos, [], 'a.pdf'), [null], 'sin deuda y sin nada pendiente: no se carga nada');
const salda = planCarga(r.grupos, [{ id: 'z', dominio: 'AB111CD', municipio: 'ARBA (patentes)', cantidad: 1, estado: 'impaga', detalles: '' }], 'a.pdf')[0];
assert.deepEqual([salda.salda, salda.fila.estado], [true, 'pagada'], 'si figuraba una deuda de ARBA, se da por pagada');
r = leerMultas(arbaLineas(true));
assert.deepEqual([r.arba.total, r.arba.multas, r.arba.conceptos.map(c => c.letra).join('')], [45000.5, 5000.5, 'AC']);
assert.deepEqual(resumen(r), ['AB111CD|ARBA (patentes)|1']);
assert.match(detallesDe(r.grupos[0], 'a.pdf', new Date('2026-11-13T15:00:00Z')), /total adeudado \$ 45\.000,50\.\n- Períodos adeudados: \$ 40\.000,00\n- Multas adeudadas: \$ 5\.000,50$/);

console.log('MULTAS EN PDF OK');
