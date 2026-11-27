export const TIPOS = { auto: 'Auto', camioneta: 'Camioneta / SUV', utilitario: 'Utilitario', moto: 'Moto' };
export const COMBUSTIBLES = ['Nafta', 'Diésel', 'GNC', 'Nafta/GNC', 'Híbrido', 'Eléctrico'];
export const TRANSMISIONES = ['Manual', 'Automática'];
export const MONEDAS = { ARS: '$', USD: 'US$' };

export const DOC_ITEMS = {
  titulo: 'Título',
  informe_dominio: 'Informe de dominio',
  multas: 'Multas',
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

export const INTERESADO_ESTADOS = {
  nuevo: 'Nuevo', contactado: 'Contactado', seguimiento: 'En seguimiento', compro: 'Compró', perdido: 'No compró',
};
export const INTERESADO_ACTIVOS = ['nuevo', 'contactado', 'seguimiento'];

export const ORIGENES = {
  salon: 'Salón', whatsapp: 'WhatsApp', catalogo: 'Catálogo web', mercadolibre: 'MercadoLibre',
  marketplace: 'Marketplace', instagram: 'Instagram', referido: 'Recomendado', otro: 'Otro',
};

export const PUBLI_ESTADOS = { no: 'No publicado', publicado: 'Publicado', pausado: 'Pausado', finalizado: 'Finalizado' };
