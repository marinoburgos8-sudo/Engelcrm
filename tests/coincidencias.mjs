// Pruebas del cruce comprador <-> auto (marca y modelo). Uso: node tests/coincidencias.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
const { coincide, evaluar, textoBusqueda } = await import('../web/js/negocio.js');
const { separarModelo, marcaCanonica, marcaEnTexto, marcaParecida, modeloParecido, esFamilia, AUTOS, MOTOS } = await import('../web/js/marcas.js');
const { entenderBusqueda } = await import('../web/js/entender.js');

const auto = v => ({ archivado: false, id: String(Math.random()), ...v });
const busca = b => ({ tipo: 'compra', estado: 'nuevo', b_moneda: 'USD', ...b });
const casos = [
  ['Hilux SRV encuentra Hilux SR 4x4', { b_marca: 'Toyota', b_modelo: 'Hilux SRV' }, { marca: 'TOYOTA', modelo: 'Hilux SR 4x4' }, true],
  ['Corolla encuentra Corolla XEI', { b_marca: 'toyota', b_modelo: 'Corolla' }, { marca: 'Toyota', modelo: 'Corolla XEI 2.0 CVT' }, true],
  ['Corolla NO es Corolla Cross', { b_marca: 'Toyota', b_modelo: 'Corolla' }, { marca: 'Toyota', modelo: 'Corolla Cross XEI' }, false],
  ['Corolla Cross NO es Corolla', { b_marca: 'Toyota', b_modelo: 'Corolla Cross' }, { marca: 'Toyota', modelo: 'Corolla XEI' }, false],
  ['VW = Volkswagen', { b_marca: 'VW', b_modelo: 'amarok' }, { marca: 'Volkswagen', modelo: 'Amarok V6 Extreme' }, true],
  ['Gol NO es Gol Trend (son autos distintos)', { b_marca: 'Volkswagen', b_modelo: 'Gol' }, { marca: 'Volkswagen', modelo: 'Gol Trend Pack' }, false],
  ['Gol Trend NO es Gol', { b_marca: 'Volkswagen', b_modelo: 'Gol Trend' }, { marca: 'Volkswagen', modelo: 'Gol 1.4 Power' }, false],
  ['Gol Trend encuentra Gol Trend con version', { b_marca: 'VW', b_modelo: 'gol trend' }, { marca: 'Volkswagen', modelo: 'Gol Trend Highline 1.6' }, true],
  ['Gol encuentra Gol con version', { b_marca: 'VW', b_modelo: 'Gol' }, { marca: 'Volkswagen', modelo: 'Gol Power 1.4 3P' }, true],
  ['Onix NO es Onix Plus', { b_marca: 'Chevrolet', b_modelo: 'Onix' }, { marca: 'Chevrolet', modelo: 'Onix Plus LTZ' }, false],
  ['Siena NO es Grand Siena', { b_marca: 'Fiat', b_modelo: 'Siena' }, { marca: 'Fiat', modelo: 'Grand Siena Attractive' }, false],
  ['Polo NO es Polo Classic', { b_marca: 'VW', b_modelo: 'Polo' }, { marca: 'Volkswagen', modelo: 'Polo Classic 1.6' }, false],
  ['Cherokee NO es Grand Cherokee', { b_marca: 'Jeep', b_modelo: 'Cherokee' }, { marca: 'Jeep', modelo: 'Grand Cherokee Limited' }, false],
  ['Mazda 3 NO es CX-3', { b_marca: 'Mazda', b_modelo: '3' }, { marca: 'Mazda', modelo: 'CX-3' }, false],
  ['Hilux NO es SW4 (aunque diga Hilux SW4)', { b_marca: 'Toyota', b_modelo: 'Hilux' }, { marca: 'Toyota', modelo: 'Hilux SW4 SRX' }, false],
  ['SW4 encuentra Hilux SW4', { b_marca: 'Toyota', b_modelo: 'SW4' }, { marca: 'Toyota', modelo: 'Hilux SW4 SRX' }, true],
  ['Range Rover NO es Evoque', { b_marca: 'Land Rover', b_modelo: 'Range Rover' }, { marca: 'Land Rover', modelo: 'Range Rover Evoque' }, false],
  ['Classic = Corsa Classic (mismo auto)', { b_marca: 'Chevrolet', b_modelo: 'Classic' }, { marca: 'Chevrolet', modelo: 'Corsa Classic 1.4' }, true],
  ['Tiggo sin numero abarca Tiggo 4', { b_marca: 'Chery', b_modelo: 'Tiggo' }, { marca: 'Chery', modelo: 'Tiggo 4 Pro' }, true],
  ['Tiggo 4 NO es Tiggo 7', { b_marca: 'Chery', b_modelo: 'Tiggo 4' }, { marca: 'Chery', modelo: 'Tiggo 7 Pro' }, false],
  ['Twister = CB 250 Twister (misma moto)', { b_tipo: 'moto', b_marca: 'Honda', b_modelo: 'Twister' }, { tipo: 'moto', marca: 'Honda', modelo: 'CB 250 Twister' }, true],
  ['C3 NO es C3 Aircross', { b_marca: 'Citroen', b_modelo: 'C3' }, { marca: 'Citroën', modelo: 'C3 Aircross Feel' }, false],
  ['Tiguan NO es Tiguan Allspace', { b_marca: 'VW', b_modelo: 'Tiguan' }, { marca: 'Volkswagen', modelo: 'Tiguan Allspace' }, false],
  ['208 con la marca dentro del modelo', { b_marca: 'Peugeot', b_modelo: '208' }, { marca: '', modelo: 'Peugeot 208 Allure 1.6' }, true],
  ['Otra marca no coincide', { b_marca: 'Ford', b_modelo: 'Ranger' }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Camioneta: no descarta un auto mal tipificado', { b_tipo: 'camioneta', b_combustible: 'Diésel' }, { tipo: 'auto', marca: 'Toyota', modelo: 'Hilux', combustible: 'Diésel' }, true],
  ['Sedán NO encuentra un Gol (hatchback)', { b_tipo: 'sedan' }, { tipo: 'auto', marca: 'Volkswagen', modelo: 'Gol Trend' }, false],
  ['Sedán encuentra un Cronos cargado como Auto', { b_tipo: 'sedan' }, { tipo: 'auto', marca: 'Fiat', modelo: 'Cronos Drive' }, true],
  ['Auto (cualquiera) encuentra un hatchback', { b_tipo: 'auto' }, { tipo: 'hatchback', marca: 'Fiat', modelo: 'Argo' }, true],
  ['Hatchback encuentra un hatchback', { b_tipo: 'hatchback' }, { tipo: 'hatchback', marca: 'Peugeot', modelo: '208' }, true],
  ['Hatchback NO encuentra un sedán', { b_tipo: 'hatchback' }, { tipo: 'sedan', marca: 'Toyota', modelo: 'Corolla' }, false],
  ['Pick-up encuentra Hilux cargada como camioneta', { b_tipo: 'pickup' }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'Hilux' }, true],
  ['Pick-up NO encuentra una SUV', { b_tipo: 'pickup' }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'SW4' }, false],
  ['Camioneta encuentra una SUV', { b_tipo: 'camioneta' }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade' }, true],
  ['Sedán NO encuentra una camioneta', { b_tipo: 'sedan' }, { tipo: 'pickup', marca: 'Ford', modelo: 'Ranger' }, false],
  ['Furgón encuentra un furgón', { b_tipo: 'furgon' }, { tipo: 'furgon', marca: 'Renault', modelo: 'Master' }, true],
  ['Furgón encuentra una Sprinter cargada como Utilitario', { b_tipo: 'furgon' }, { tipo: 'utilitario', marca: 'Mercedes-Benz', modelo: 'Sprinter' }, true],
  ['Furgón NO encuentra una pick-up', { b_tipo: 'furgon' }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Furgón NO encuentra un auto', { b_tipo: 'furgon' }, { tipo: 'auto', marca: 'Toyota', modelo: 'Corolla' }, false],
  ['Utilitario encuentra un furgón', { b_tipo: 'utilitario' }, { tipo: 'furgon', marca: 'Fiat', modelo: 'Ducato' }, true],
  ['Camioneta (cualquiera) encuentra un furgón', { b_tipo: 'camioneta' }, { tipo: 'furgon', marca: 'Fiat', modelo: 'Ducato' }, true],
  ['Pick-up NO encuentra un furgón', { b_tipo: 'pickup' }, { tipo: 'furgon', marca: 'Fiat', modelo: 'Ducato' }, false],
  ['Moto no coincide con auto', { b_tipo: 'moto' }, { tipo: 'auto', marca: 'Fiat', modelo: 'Palio' }, false],
  ['Modelo que no está en la lista', { b_marca: 'Zxauto', b_modelo: 'Terralord' }, { marca: 'Zxauto', modelo: 'TERRALORD LX CAB DOBLE' }, true],
  ['KYC Mamut encuentra un Mamut Box Refrigerado', { b_marca: 'kyc', b_modelo: 'mamut' }, { marca: 'KYC', modelo: 'MAMUT BOX REFRIGERADO' }, true],
  ['Pick-up encuentra un Mamut cargado como Auto', { b_tipo: 'pickup' }, { tipo: 'auto', marca: 'KYC', modelo: 'Mamut Cabina Doble' }, true],
  ['Furgón encuentra un KYC V7 cargado como Camioneta', { b_tipo: 'furgon' }, { tipo: 'camioneta', marca: 'KYC', modelo: 'V7' }, true],
  ['Moto Guzzi V7 sigue siendo una moto', { b_tipo: 'moto' }, { tipo: 'auto', marca: 'Moto Guzzi', modelo: 'V7' }, true],
  ['Con marca y modelo, el año fuera de rango no descarta (baja la prioridad)', { b_marca: 'Toyota', b_modelo: 'Hilux', b_anio_desde: 2020 }, { marca: 'Toyota', modelo: 'Hilux SRV', anio: 2016 }, true],
  ['Sin marca ni modelo, los demás datos sí descartan', { b_tipo: 'camioneta', b_combustible: 'Nafta' }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'Hilux', combustible: 'Diésel' }, false],
  ['Mayúsculas y acentos no importan', { b_marca: 'TOYOTA', b_modelo: 'HILUX', b_combustible: 'diesel', b_transmision: 'AUTOMATICA' }, { marca: 'toyota', modelo: 'hilux srv', combustible: 'Diésel', transmision: 'Automática' }, true],
  ['Golf NO es Gol (palabra distinta)', { b_marca: 'Volkswagen', b_modelo: 'Golf' }, { marca: 'Volkswagen', modelo: 'Gol' }, false],
  ['Gol NO es Golf', { b_marca: 'VW', b_modelo: 'Gol' }, { marca: 'Volkswagen', modelo: 'Golf Highline 1.4 TSI' }, false],
  ['Golf NO es Gol Trend', { b_marca: 'VW', b_modelo: 'golf' }, { marca: 'Volkswagen', modelo: 'Gol Trend Pack' }, false],
  ['208 NO es 2008', { b_marca: 'Peugeot', b_modelo: '208' }, { marca: 'Peugeot', modelo: '2008 Allure' }, false],
  ['Ka NO es Ka+', { b_marca: 'Ford', b_modelo: 'Ka' }, { marca: 'Ford', modelo: 'Ka+ SEL' }, false],
  ['Golf encuentra Golf GTI', { b_marca: 'VW', b_modelo: 'Golf' }, { marca: 'Volkswagen', modelo: 'Golf GTI' }, true],
  ['Sin marca cargada: Gol NO es Gol Trend', { b_modelo: 'Gol' }, { marca: '', modelo: 'Gol Trend' }, false],
  ['Sin marca cargada: Gol Trend encuentra Gol Trend', { b_modelo: 'Gol Trend' }, { marca: '', modelo: 'Gol Trend Pack' }, true],
  ['Auto sin marca y búsqueda con marca', { b_marca: 'Volkswagen', b_modelo: 'Amarok' }, { marca: '', modelo: 'Amarok V6' }, true],
  ['Busca utilitario: NO le aparece una moto cargada como Auto', { b_tipo: 'utilitario' }, { tipo: 'auto', marca: 'Honda', modelo: 'Wave 110' }, false],
  ['Busca utilitario: NO le aparece una moto de marca de motos', { b_tipo: 'utilitario', b_precio_max: 20000 }, { tipo: 'auto', marca: 'Motomel', modelo: 'Skua 150' }, false],
  ['Busca utilitario: NO le aparece un auto', { b_tipo: 'utilitario' }, { tipo: 'auto', marca: 'Toyota', modelo: 'Corolla' }, false],
  ['Busca utilitario: NO le aparece una camioneta', { b_tipo: 'utilitario' }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Busca utilitario: aparece una Kangoo aunque esté cargada como Auto', { b_tipo: 'utilitario' }, { tipo: 'auto', marca: 'Renault', modelo: 'Kangoo Express' }, true],
  ['Busca utilitario: aparece uno cargado como Utilitario', { b_tipo: 'utilitario' }, { tipo: 'utilitario', marca: 'Fiat', modelo: 'Fiorino' }, true],
  ['Busca moto: aparece una Wave cargada como Auto', { b_tipo: 'moto' }, { tipo: 'auto', marca: 'Honda', modelo: 'Wave' }, true],
  ['Busca auto con marca y modelo: el tipo igual se respeta', { b_tipo: 'utilitario', b_marca: 'Renault', b_modelo: 'Kangoo' }, { tipo: 'auto', marca: 'Renault', modelo: 'Kangoo' }, true],
  ['Tipo distinto descarta aunque coincida marca y modelo', { b_tipo: 'moto', b_marca: 'Honda' }, { tipo: 'auto', marca: 'Honda', modelo: 'Civic' }, false],
  ['Sin dato de km no descarta', { b_marca: 'Toyota', b_km_max: 50000 }, { marca: 'Toyota', modelo: 'Etios', km: null }, true],
  // Sin marca ni modelo, algo se tiene que poder comparar (si no, coincidiria con todo el stock)
  ['Solo precio en pesos: NO le aparece un auto en dólares', { b_moneda: 'ARS', b_precio_max: 15000000 }, { marca: 'Toyota', modelo: 'Hilux', precio: 40000, moneda: 'USD' }, false],
  ['Solo precio: aparece un auto de ese precio', { b_precio_max: 20000 }, { marca: 'Toyota', modelo: 'Etios', precio: 15000, moneda: 'USD' }, true],
  ['Quiere 0 km: uno sin usar', { b_tipo: 'suv', b_km_max: 0 }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade', km: 40 }, true],
  ['Quiere 0 km: NO uno usado', { b_tipo: 'suv', b_km_max: 0 }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade', km: 45000 }, false],
  ['Kilómetros vacío es sin límite', { b_tipo: 'suv', b_km_max: null }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade', km: 45000 }, true],
  ['Solo km y el auto no los tiene cargados', { b_km_max: 50000 }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Solo año y el auto no lo tiene cargado', { b_anio_desde: 2020 }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Solo color y el auto no lo tiene cargado', { b_color: 'Rojo' }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  ['Año con dos cifras: 18 es 2018', { b_anio_desde: 18 }, { marca: 'Toyota', modelo: 'Hilux', anio: 2005 }, false],
  ['Años al revés (de 2020 a 2015)', { b_tipo: 'camioneta', b_anio_desde: 2020, b_anio_hasta: 2015 }, { tipo: 'camioneta', marca: 'Toyota', modelo: 'Hilux', anio: 2018 }, true],
  // El mismo auto con otro nombre
  ['Kangoo encuentra Kangoo Express', { b_marca: 'Renault', b_modelo: 'Kangoo' }, { marca: 'Renault', modelo: 'Kangoo Express Confort' }, true],
  ['Kangoo NO es Renault Express', { b_marca: 'Renault', b_modelo: 'Kangoo' }, { marca: 'Renault', modelo: 'Express 1.5' }, false],
  ['Serie 3 encuentra un 320i', { b_marca: 'BMW', b_modelo: 'Serie 3' }, { marca: 'BMW', modelo: '320i Sport' }, true],
  ['Serie 3 encuentra un 335d (no está en la lista)', { b_marca: 'BMW', b_modelo: 'Serie 3' }, { marca: 'BMW', modelo: '335d' }, true],
  ['320i NO es 330i', { b_marca: 'BMW', b_modelo: '320i' }, { marca: 'BMW', modelo: 'Serie 3', version: '330i Sport' }, false],
  ['320 a secas encuentra un 320d', { b_marca: 'BMW', b_modelo: '320' }, { marca: 'BMW', modelo: '320d' }, true],
  ['Serie 1 NO encuentra un 320i', { b_marca: 'BMW', b_modelo: 'Serie 1' }, { marca: 'BMW', modelo: '320i' }, false],
  ['Clase C encuentra un C200', { b_marca: 'Mercedes', b_modelo: 'Clase C' }, { marca: 'Mercedes-Benz', modelo: 'C200 Avantgarde' }, true],
  ['Clase A encuentra un A 200', { b_marca: 'Mercedes', b_modelo: 'Clase A' }, { marca: 'Mercedes-Benz', modelo: 'A 200 AMG Line' }, true],
  ['Clase C NO es CLA', { b_marca: 'Mercedes', b_modelo: 'Clase C' }, { marca: 'Mercedes-Benz', modelo: 'CLA 200' }, false],
  ['C250 NO es C200', { b_marca: 'Mercedes', b_modelo: 'C250' }, { marca: 'Mercedes-Benz', modelo: 'C200' }, false],
  ['Mazda 3 = Mazda3', { b_marca: 'Mazda', b_modelo: '3' }, { marca: 'Mazda', modelo: 'Mazda3' }, true],
  ['Mazda 3 NO es Mazda 6', { b_marca: 'Mazda', b_modelo: 'Mazda 3' }, { marca: 'Mazda', modelo: 'Mazda6' }, false],
  ['Dodge Ram 1500 = RAM 1500', { b_marca: 'Dodge', b_modelo: 'Ram 1500' }, { marca: 'RAM', modelo: '1500 Laramie' }, true],
  ['Dodge Ram a secas NO es una Rampage', { b_marca: 'Dodge', b_modelo: 'Ram' }, { marca: 'RAM', modelo: 'Rampage' }, false],
  ['Frontier NP300 = Frontier', { b_marca: 'Nissan', b_modelo: 'Frontier' }, { marca: 'Nissan', modelo: 'NP300 Frontier LE' }, true],
  ['Renault 19 = R19', { b_marca: 'Renault', b_modelo: '19' }, { marca: 'Renault', modelo: 'R19 RN' }, true],
  ['Nueva Ranger = Ranger', { b_modelo: 'Nueva Ranger' }, { marca: 'Ford', modelo: 'Ranger XLT' }, true],
  ['Trend = Gol Trend', { b_marca: 'VW', b_modelo: 'Trend' }, { marca: 'Volkswagen', modelo: 'Gol Trend' }, true],
  ['Trend NO es Gol', { b_marca: 'VW', b_modelo: 'Trend' }, { marca: 'Volkswagen', modelo: 'Gol' }, false],
  ['Onix+ = Onix Plus', { b_marca: 'Chevrolet', b_modelo: 'Onix+' }, { marca: 'Chevrolet', modelo: 'Onix Plus' }, true],
  ['Onix+ NO es Onix', { b_marca: 'Chevrolet', b_modelo: 'Onix+' }, { marca: 'Chevrolet', modelo: 'Onix' }, false],
  // El tipo elegido se contradice con el modelo: vale el modelo
  ['Tipo Auto con modelo Kangoo', { b_tipo: 'auto', b_marca: 'Renault', b_modelo: 'Kangoo' }, { tipo: 'utilitario', marca: 'Renault', modelo: 'Kangoo' }, true],
  ['Tipo Auto con modelo EcoSport', { b_tipo: 'auto', b_marca: 'Ford', b_modelo: 'EcoSport' }, { tipo: 'suv', marca: 'Ford', modelo: 'EcoSport' }, true],
  ['Tipo Sedán con modelo Focus: NO aparece el hatchback', { b_tipo: 'sedan', b_marca: 'Ford', b_modelo: 'Focus' }, { tipo: 'hatchback', marca: 'Ford', modelo: 'Focus' }, false],
  // Varias opciones
  ['"Hilux o Amarok" encuentra las dos (Amarok)', { b_modelo: 'Hilux o Amarok' }, { marca: 'Volkswagen', modelo: 'Amarok' }, true],
  ['"Hilux o Amarok" encuentra las dos (Hilux)', { b_marca: 'Toyota', b_modelo: 'Hilux o Amarok' }, { marca: 'Toyota', modelo: 'Hilux' }, true],
  ['"Hilux o Amarok" NO encuentra una Ranger', { b_modelo: 'Hilux o Amarok' }, { marca: 'Ford', modelo: 'Ranger' }, false],
  ['"T-Cross/Nivus"', { b_marca: 'VW', b_modelo: 'T-Cross/Nivus' }, { marca: 'Volkswagen', modelo: 'Nivus' }, true],
  ['"Gol, Fiesta"', { b_modelo: 'Gol, Fiesta' }, { marca: 'Ford', modelo: 'Fiesta' }, true],
  ['"Toyota o Ford" en la marca', { b_marca: 'Toyota o Ford' }, { marca: 'Ford', modelo: 'Ranger' }, true],
  ['"Serie 1 o 3"', { b_marca: 'BMW', b_modelo: 'Serie 1 o 3' }, { marca: 'BMW', modelo: '320i' }, true],
  ['"Corolla 1.8/2.0" es un solo modelo', { b_marca: 'Toyota', b_modelo: 'Corolla 1.8/2.0' }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  // Errores de tipeo
  ['Corola = Corolla', { b_marca: 'Toyota', b_modelo: 'Corola' }, { marca: 'Toyota', modelo: 'Corolla' }, true],
  ['Amarock sin la marca', { b_modelo: 'Amarock' }, { marca: 'Volkswagen', modelo: 'Amarok V6' }, true],
  ['Peugot = Peugeot', { b_marca: 'Peugot', b_modelo: '208' }, { marca: 'Peugeot', modelo: '208' }, true],
  ['El auto está mal escrito', { b_marca: 'Toyota', b_modelo: 'Corolla' }, { marca: 'Toyta', modelo: 'Corola XEI' }, true],
  ['Goll puede ser Gol o Golf: no se adivina', { b_marca: 'VW', b_modelo: 'Goll' }, { marca: 'Volkswagen', modelo: 'Golf' }, false],
  // Datos en otro campo
  ['La marca adentro del modelo', { b_modelo: 'Toyota Hilux' }, { marca: 'Toyota', modelo: 'Hilux SRX' }, true],
  ['La marca repetida', { b_marca: 'Toyota', b_modelo: 'Toyota Hilux' }, { marca: 'Toyota', modelo: 'Hilux SRX' }, true],
  ['El modelo en el campo Marca', { b_marca: 'Hilux' }, { marca: 'Toyota', modelo: 'Hilux SRX' }, true],
  ['La marca de otro modelo: vale el modelo', { b_marca: 'Toyota', b_modelo: 'Amarok' }, { marca: 'Volkswagen', modelo: 'Amarok' }, true],
  ['Una versión con nombre de otro modelo no cambia la marca', { b_marca: 'Citroën', b_modelo: 'Shine' }, { marca: 'Dongfeng', modelo: 'Shine' }, false],
  ['"SUV" en el campo Modelo', { b_marca: 'Toyota', b_modelo: 'SUV' }, { marca: 'Toyota', modelo: 'RAV4' }, true],
  ['"SUV" en el campo Modelo: NO una pick-up', { b_marca: 'Toyota', b_modelo: 'SUV' }, { marca: 'Toyota', modelo: 'Hilux' }, false],
  ['"camioneta Hilux"', { b_modelo: 'camioneta Hilux' }, { marca: 'Toyota', modelo: 'Hilux' }, true],
  ['"Cualquiera" es lo mismo que nada', { b_marca: 'Cualquiera', b_tipo: 'suv' }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade' }, true],
  ['Color "Blanca o gris"', { b_tipo: 'suv', b_color: 'Blanca o gris' }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade', color: 'Gris Plata' }, true],
  ['Color "menos negro"', { b_tipo: 'suv', b_color: 'menos negro' }, { tipo: 'suv', marca: 'Jeep', modelo: 'Renegade', color: 'Negro' }, false],
  ['Caja CVT es automática', { b_tipo: 'sedan', b_transmision: 'Automática' }, { tipo: 'sedan', marca: 'Toyota', modelo: 'Corolla', transmision: 'CVT' }, true],
];
for (const [nombre, b, v, esperado] of casos) assert.equal(coincide(busca(b), auto(v)), esperado, nombre);

// Prioridad: el que coincide en más datos va primero
const comprador = busca({ b_marca: 'Toyota', b_modelo: 'Hilux', b_anio_desde: 2020, b_km_max: 80000, b_combustible: 'Diésel' });
const mejor = evaluar(comprador, auto({ marca: 'Toyota', modelo: 'Hilux SRV', anio: 2021, km: 50000, combustible: 'Diésel' }));
const peor = evaluar(comprador, auto({ marca: 'Toyota', modelo: 'Hilux DX', anio: 2015, km: 200000, combustible: 'Diésel' }));
assert.ok(mejor.base && peor.base, 'los dos son oportunidad (misma marca y modelo)');
assert.ok(mejor.puntaje > peor.puntaje, 'el que coincide en más datos tiene más prioridad');
assert.equal(mejor.si, 5);
assert.equal(peor.no, 2);
const sinDato = evaluar(comprador, auto({ marca: 'Toyota', modelo: 'Hilux' }));
assert.ok(sinDato.puntaje < mejor.puntaje && sinDato.puntaje > peor.puntaje, 'sin datos queda en el medio');

assert.match(textoBusqueda(busca({ b_marca: 'Toyota', b_km_max: 0 })), /0 km/);
assert.match(textoBusqueda(busca({ b_marca: 'Toyota', b_km_max: 80000 })), /hasta 80\.000 km/);
assert.doesNotMatch(textoBusqueda(busca({ b_marca: 'Toyota', b_km_max: null })), /km/);

assert.deepEqual(separarModelo('Toyota', 'Corolla XEI 2.0 CVT'), { modelo: 'Corolla', version: 'XEI 2.0 CVT', conocido: true });
assert.deepEqual(separarModelo('Toyota', 'Corolla Cross XEI'), { modelo: 'Corolla Cross', version: 'XEI', conocido: true });
assert.equal(separarModelo('Chevrolet', 'S10 High Country 4x4').modelo, 'S10');
assert.equal(separarModelo('Mercedes', 'Sprinter 415 Furgón').modelo, 'Sprinter');
assert.equal(marcaCanonica('vw'), 'Volkswagen');
assert.equal(marcaCanonica('CITROEN'), 'Citroën');
assert.deepEqual(marcaEnTexto('Mercedes Benz Sprinter 415'), { marca: 'Mercedes-Benz', resto: 'Sprinter 415' });
assert.deepEqual(separarModelo('Toyota', 'Toyota Hilux SRX'), { modelo: 'Hilux', version: 'SRX', conocido: true });
assert.deepEqual(separarModelo('Renault', 'Kangoo Express Confort'), { modelo: 'Kangoo', version: 'Express Confort', conocido: true });
assert.deepEqual(['Peugot', 'Volksvagen', 'Mercedez', 'Bravo', 'Honda', 'Zxauto'].map(marcaParecida), ['Peugeot', 'Volkswagen', 'Mercedes-Benz', '', '', '']);
assert.deepEqual([['Toyota', 'Corola Cross'], ['Volkswagen', 'Gol Tren'], ['Chevrolet', 'Onyx'], ['Volkswagen', 'Goll'], ['Honda', 'BR-V'], ['Volkswagen', 'Highline']]
  .map(([m, t]) => modeloParecido(m, t)), ['Corolla Cross', 'Gol Trend', 'Onix', '', '', '']);
const opciones = b => entenderBusqueda(b).opciones.map(o => [o.marca, o.modelo, o.tipo].filter(Boolean).join(' '));
assert.deepEqual(opciones({ b_marca: 'Tesla', b_modelo: 'Model Y Long Range' }), ['Tesla Model Y Long Range'], 'la "y" del nombre no separa');
assert.deepEqual(opciones({ b_modelo: 'Hilux y Ranger' }), ['Toyota Hilux', 'Ford Ranger']);
assert.deepEqual(opciones({ b_modelo: 'SUV o pick up' }), ['suv', 'pickup']);
assert.equal(entenderBusqueda({ b_modelo: '2018 en adelante' }).desde, 2018, '"modelo 2018" es el año');
assert.equal(entenderBusqueda({ b_marca: 'indistinto', b_modelo: '-', b_color: 'cualquiera' }).hay, false);
// Auditoria de toda la base: dos modelos distintos de una marca NUNCA coinciden entre si,
// salvo los nombres del mismo vehiculo (alias) y las familias genericas ("Tiggo" sin numero).
let pares = 0;
for (const base of [AUTOS, MOTOS]) {
  for (const [marca, txt] of Object.entries(base)) {
    const ms = txt.split('|');
    for (const a of ms) for (const b of ms) {
      if (a === b) continue;
      const esperado = separarModelo(marca, a).modelo === separarModelo(marca, b).modelo || esFamilia(marca, a, b);
      const tipo = base === MOTOS ? 'moto' : undefined;
      const r = coincide(busca({ b_marca: marca, b_modelo: a }), auto({ marca, modelo: b, tipo }));
      assert.equal(r, esperado, `${marca}: buscar "${a}" ${esperado ? 'debería' : 'NO debería'} encontrar "${b}"`);
      pares++;
    }
  }
}
console.log(`COINCIDENCIAS OK (${casos.length} casos y ${pares} pares de modelos de la base)`);
