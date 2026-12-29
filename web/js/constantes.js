// Tipos de vehiculo. "Auto" y "Camioneta" son generales (carroceria sin especificar);
// los demas son su detalle: quien busca "Auto" acepta un hatchback o un sedan, pero
// quien busca "Sedán" no acepta un hatchback.
export const TIPOS = {
  auto: 'Auto', hatchback: 'Hatchback', sedan: 'Sedán', rural: 'Rural / Station wagon', monovolumen: 'Monovolumen', coupe: 'Coupé / Convertible',
  camioneta: 'Camioneta', suv: 'SUV', pickup: 'Pick-up', furgon: 'Furgón',
  utilitario: 'Utilitario', moto: 'Moto',
};
export const FAMILIA_TIPO = { hatchback: 'auto', sedan: 'auto', rural: 'auto', monovolumen: 'auto', coupe: 'auto', suv: 'camioneta', pickup: 'camioneta', furgon: 'camioneta' };
export const familiaTipo = t => FAMILIA_TIPO[t] || t;
// Opciones para elegir el tipo: "para buscar" (interesado que compra) o de un vehiculo concreto
export function opcionesTipo(paraBuscar = false) {
  const o = paraBuscar ? { '': 'Cualquiera' } : {};
  for (const [k, t] of Object.entries(TIPOS)) {
    if (k === 'auto') o[k] = paraBuscar ? 'Auto (cualquiera)' : 'Auto (sin especificar)';
    else if (k === 'camioneta') o[k] = paraBuscar ? 'Camioneta (pick-up, SUV o furgón)' : 'Camioneta (sin especificar)';
    else o[k] = FAMILIA_TIPO[k] ? `${TIPOS[FAMILIA_TIPO[k]]} · ${t}` : t;
  }
  return o;
}
// Compara el tipo buscado con el del vehiculo: 'si', 'no' o 'sin dato'
// ('sin dato' = el vehiculo esta cargado como "Auto" a secas y se busca un sedan, por ejemplo)
export function compararTipo(buscado, real) {
  if (!buscado || buscado === real) return 'si';
  if (familiaTipo(real) === buscado) return 'si';
  // Un furgon es un utilitario; un utilitario (Master, Sprinter, Kangoo...) puede ser un furgon
  if (buscado === 'utilitario' && real === 'furgon') return 'si';
  if (buscado === 'furgon' && real === 'utilitario') return 'sin dato';
  if (familiaTipo(buscado) === real) return 'sin dato';
  return 'no';
}
export const COMBUSTIBLES = ['Nafta', 'Diésel', 'GNC', 'Nafta/GNC', 'Híbrido', 'Eléctrico'];
export const TRANSMISIONES = ['Manual', 'Automática'];
export const MONEDAS = { ARS: '$', USD: 'US$' };

export const DOC_ITEMS = {
  titulo: 'Título',
  informe_dominio: 'Informe de dominio',
  multas: 'Multas / SUAT',
  patentes: 'Patentes',
  f08: 'Formulario 08',
  cedula: 'Cédula',
  verificacion: 'Verificación policial',
  vtv: 'VTV',
  peritaje: 'Peritaje',
};
export const DOC_ESTADOS = {
  faltante: 'Faltante', pedido: 'Pedido', en_proceso: 'En proceso', listo: 'Listo', no_aplica: 'No aplica',
};

export const VENTA_ESTADOS = {
  en_proceso: 'En proceso', lista: 'Lista para entregar', entregado: 'Entregado', cancelado: 'Cancelado',
};

export const INFRACCION_ESTADOS = {
  impaga: 'Impaga', en_gestion: 'En gestión', pagada: 'Pagada', anulada: 'Anulada',
};

export const INTERESADO_TIPOS = { compra: 'Quiere comprar', vende: 'Quiere vender / consignar' };
export const INTERESADO_ESTADOS = {
  nuevo: 'Nuevo', contactado: 'Contactado', seguimiento: 'En seguimiento', compro: 'Cerrado', perdido: 'Perdido',
};
// Como se lee el estado "cerrado" segun el tipo
export const estadoInteresado = i => (i.estado === 'compro' ? (i.tipo === 'vende' ? 'Vendió / consignó' : 'Compró') : INTERESADO_ESTADOS[i.estado]);

export const OPORTUNIDAD_ESTADOS = {
  nueva: 'Nueva: hay que contactar', contactado: 'Contactado', negociando: 'Negociando',
  concretada: 'Concretada', descartada: 'Descartada',
};
export const OPORTUNIDAD_PENDIENTES = ['nueva', 'contactado', 'negociando'];
export const INTERESADO_ACTIVOS = ['nuevo', 'contactado', 'seguimiento'];

export const ORIGENES = {
  salon: 'Salón', whatsapp: 'WhatsApp', catalogo: 'Catálogo web', mercadolibre: 'MercadoLibre',
  marketplace: 'Marketplace', instagram: 'Instagram', referido: 'Recomendado', otro: 'Otro',
};

export const PUBLI_ESTADOS = { no: 'No publicado', publicado: 'Publicado', pausado: 'Pausado', finalizado: 'Finalizado' };
