export const TIPOS = { auto: 'Auto', camioneta: 'Camioneta / SUV', utilitario: 'Utilitario', moto: 'Moto' };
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
  nueva: 'Nueva: hay que contactar', contactado: 'Contacté a ambos', negociando: 'Negociando',
  concretada: 'Concretada', descartada: 'Descartada',
};
export const OPORTUNIDAD_PENDIENTES = ['nueva', 'contactado', 'negociando'];
export const INTERESADO_ACTIVOS = ['nuevo', 'contactado', 'seguimiento'];

export const ORIGENES = {
  salon: 'Salón', whatsapp: 'WhatsApp', catalogo: 'Catálogo web', mercadolibre: 'MercadoLibre',
  marketplace: 'Marketplace', instagram: 'Instagram', referido: 'Recomendado', otro: 'Otro',
};

export const PUBLI_ESTADOS = { no: 'No publicado', publicado: 'Publicado', pausado: 'Pausado', finalizado: 'Finalizado' };
