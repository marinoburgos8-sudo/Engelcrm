// Fechas siempre con el dia de Argentina, aunque el equipo tenga otra zona horaria.
// Uso: node tests/fechas.mjs  (se corre ademas con varias zonas: TZ=Asia/Tokyo node tests/fechas.mjs)
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const u = await import('../web/js/util.js');

// 23:30 del 15/12 en Argentina = 02:30 del 16/12 en UTC: sigue siendo el 15 en Argentina
assert.equal(u.diaLocal('2026-12-16T02:30:00Z'), '2026-12-15');
assert.equal(u.diaLocal('2026-12-16T03:00:00Z'), '2026-12-16', 'a la medianoche de Argentina cambia el dia');
assert.equal(u.diaLocal('2026-12-15T23:59:00-03:00'), '2026-12-15');
assert.equal(u.horaArgentina('2026-12-16T02:30:00Z'), 23);
assert.equal(u.horaArgentina('2026-12-16T03:00:00Z'), 0);
// Cuentas de dias: sin horas, no les afectan los cambios de horario de otros paises
assert.equal(u.diasEntre('2026-03-07', '2026-03-09'), 2);
assert.equal(u.diasEntre('2026-10-31', '2026-11-02'), 2);
assert.equal(u.diasEntre('2026-12-31', '2027-01-01'), 1);
assert.equal(u.diasEntre('2028-02-28', '2028-03-01'), 2, 'año bisiesto');
assert.equal(u.sumarDias('2026-12-30', 3), '2027-01-02');
assert.equal(u.sumarDias('2026-03-08', -1), '2026-03-07');
assert.equal(u.sumarDias(u.hoy(), 0), u.hoy());
assert.equal(u.diasHasta(u.hoy()), 0);
assert.equal(u.diasHasta(u.sumarDias(u.hoy(), 1)), 1);
assert.equal(u.diasHasta(u.sumarDias(u.hoy(), -1)), -1);
assert.equal(u.diaSemana('2026-12-16'), 3, 'miércoles');
assert.match(u.fechaLarga('2027-01-03', false), /^domingo 3 de enero de 2027$/);
assert.equal(u.leerFecha('29/2/2028'), '2028-02-29');
assert.equal(u.leerFecha('29/2/2027'), undefined);
// "Hoy" es el de Argentina
const ar = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
assert.equal(u.hoy(), ar);
assert.match(u.fmtFechaHora('2026-12-16T02:30:00Z'), /15\/12\/2026.*23:30/);

console.log(`FECHAS OK (zona del equipo: ${Intl.DateTimeFormat().resolvedOptions().timeZone})`);
