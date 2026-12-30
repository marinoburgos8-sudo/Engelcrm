// Prueba como se leen los numeros que escribe la gente: precios, kilometros, años y telefonos. Tambien los buscadores, y que
// las planillas que se descargan no lleven formulas escondidas. Uso: node tests/numeros.mjs
import assert from 'node:assert/strict';
import { leerNum, leerAnio, errorAnio, fmtNum, leerTelefono, telWhatsApp, usarAreaDe, encuentra, aCSV } from '../web/js/util.js';

let casos = 0;
const igual = (real, esperado, que) => { casos++; assert.deepEqual(real, esperado, que); };

// ---- Numeros de una planilla o de un aviso
for (const [texto, n] of Object.entries({
  '15000,50': 15001, '15.000,00': 15000, '35,600.00': 35600, '62000.0': 62000, '62000.000': 62000, '1.234.567': 1234567, '1 234 567': 1234567, '90.000': 90000, '90000 km': 90000, 'US$ 15.000': 15000,
  '80 mil': 80000, '80k': 80000, '80 lucas': 80000, '1,5 millones': 1500000, '12.5M': 12500000, '25 palos': 25000000, '1 millon 500 mil': 1500000, 0: 0, '': null, 'a convenir': null,
})) igual(leerNum(texto), n, `"${texto}"`);
igual([leerNum(null), leerNum(undefined), leerNum(NaN), leerNum(18500)], [null, null, null, 18500]);
// ---- Lo mismo escrito en un campo de la pantalla: los puntos son siempre de miles
for (const [texto, n] of Object.entries({ '80.000': 80000, '15.00': 1500, '1500.000': 1500000, '15.0000': 150000, '15000': 15000, '1.5 millones': 1500000, '15.000,50': 15001, '80 mil': 80000 })) {
  igual(leerNum(texto, { escribiendo: true }), n, `escribiendo "${texto}"`);
}
igual([fmtNum(90000), fmtNum('90.000'), fmtNum('120.500'), fmtNum(null), fmtNum('0')], ['90.000', '90.000', '120.500', '', '0']);

// ---- Años
const este = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).slice(0, 4));
for (const [texto, anio] of [['2018', 2018], [2018, 2018], ['18', 2018], ['98', 1998], [' 2018 ', 2018], ['2.018', undefined], ['2019.0', 2019], ['', null], [null, null], [String(este + 1), este + 1], [String(este + 2), undefined],
  ['1850', undefined], ['201', undefined], ['20188', undefined], ['nuevo', undefined]]) igual(leerAnio(texto), anio, `año "${texto}"`);
igual([errorAnio('2018'), errorAnio('')], ['', '']);
assert.match(errorAnio('201'), /"201" no puede ser un año/);

// ---- Telefonos: el link de WhatsApp necesita 549 + codigo de area + numero (10 cifras), sin 0 ni 15
for (const [tel, wa] of [
  ['11 2345 6789', '5491123456789'], ['011 15 2345-6789', '5491123456789'], ['+54 9 11 2345-6789', '5491123456789'], ['+54 11 15 2345 6789', '5491123456789'], ['11-1550-1234', '5491115501234'],
  ['221 555 1111', '5492215551111'], ['0221 15 555-1111', '5492215551111'], ['54 9 2215551111', '5492215551111'], ['2215 55-1111', '5492215551111'], ['351 555 0000', '5493515550000'], ['0054 9 351 555 0000', '5493515550000'],
  ['341 512 3456', '5493415123456'], ['291 512 3456', '5492915123456'], ['381 598 7654', '5493815987654'], ['2923 15 456789', '5492923456789'], ['2923 456789', '5492923456789'],
  ['15 2345 6789', '5491123456789'], ['2345 6789', '5491123456789'], ['4444 9876', '5491144449876'], ['+598 99 123 456', '59899123456'], ['00598 99 123 456', '59899123456'],
  ['3515550000 / 3516660000', '5493515550000'], ['tel 11 2345 6789 (Juan)', '5491123456789'], ['11 2345 6789 int 204', '5491123456789'], ['', ''],
]) igual(telWhatsApp(tel), wa, `teléfono "${tel}"`);
for (const tel of ['4555', '11 2345', '351 555', 'no tiene']) igual(leerTelefono(tel).completo, false, `"${tel}" está incompleto`);
// Los que se anotan sin codigo de area usan el de la concesionaria (Ajustes)
usarAreaDe('351 555 0000');
igual([telWhatsApp('15 555 1234'), telWhatsApp('555 1234'), telWhatsApp('11 2345 6789'), telWhatsApp('15 2345 6789')], ['5493515551234', '5493515551234', '5491123456789', '5491123456789'], 'área 351');
usarAreaDe('2477 15 456789');
igual([telWhatsApp('15 456789'), telWhatsApp('456789'), telWhatsApp('351 555 0000')], ['5492477456789', '5492477456789', '5493515550000'], 'área 2477');
usarAreaDe('');
igual(telWhatsApp('2345 6789'), '5491123456789', 'sin WhatsApp cargado en Ajustes: área 11');

// ---- Buscadores: todas las palabras en cualquier orden, sin importar acentos ni como se anoto el telefono
const ficha = 'Toyota Corolla XEI 2.0 2019 Gris'; const citroen = 'Citroën C3 Aircross 2021';
for (const [busca, texto, tel, si] of [
  ['corolla 2019', ficha, '', true], ['2019 TOYOTA', ficha, '', true], ['  corolla   gris ', ficha, '', true], ['', ficha, '', true], ['corolla 2018', ficha, '', false], ['citroen 2021', citroen, '', true], ['aircross c3', citroen, '', true],
  ['1155550202', 'Ana 11 5555-0202', '11 5555-0202', true], ['+54 9 11 5555-0202', 'Ana 11 5555-0202', '11 5555-0202', true], ['15 5555 0202', 'Ana 11 5555-0202', '11 5555-0202', true], ['5555 0202', 'Ana 1155550202', '1155550202', true],
  ['549115555', 'Ana 11 5555-0202', '11 5555-0202', true], ['1155550203', 'Ana 11 5555-0202', '11 5555-0202', false], ['2019', 'Ana', '11 5555-0202', false], ['351 555 0000', 'Ana 11 5555-0202', '11 5555-0202', false], ['1155550202', 'Ana', '', false],
]) igual(encuentra(busca, texto, tel), si, `buscar "${busca}" en "${texto}"`);

// ---- Planillas que se descargan: un texto que Excel tomaria como formula va con ' adelante; los numeros no
const planilla = await aCSV([{ a: '=HYPERLINK("http://malo")', b: '+54 9 11', c: '-1+1', d: '@SUM(1)', e: 'Pérez; Juan', f: 'dijo "sí"', g: 15000, h: null }],
  ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(c => [c, c.toUpperCase()])).text();
igual(planilla.replace(/^\ufeff/, '').split('\r\n'), ['A;B;C;D;E;F;G;H', '"\'=HYPERLINK(""http://malo"")";\'+54 9 11;\'-1+1;\'@SUM(1);"Pérez; Juan";"dijo ""sí""";15000;']);

console.log(`NUMEROS OK (${casos} casos)`);
