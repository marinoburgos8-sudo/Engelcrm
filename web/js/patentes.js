// El dominio (la patente) no se muestra nunca en el catalogo de los clientes. El campo Dominio no se manda;
// esto borra ademas una patente escrita en un texto (version, descripcion...).
// La base hace lo mismo (ocultar_patente en supabase/actualizar.sql): si se cambia una regla, cambiarla en los dos.
const NO_ES = 'ADV|AIR|AKT|ALP|AMG|ASX|AYA|BIZ|BMW|BOB|BOX|BOY|BRZ|BYD|CBR|CLA|CLK|CLS|CRF|CTS|DAY|DBX|DLX|DUE|DXR|ECO|EQA|EQB|EQC|EQE|EQS|EXC|FAT|FIT|FOX|FUN|GAC|GLA|GLB|GLC|GLE|GLH|GLK|GLS|GMX|GOL|GSX|GTL|GTS|GTX|GWM|GXL|HAN|HOT|IKA|JAC|JET|JMC|JOY|KIA|KLR|KLX|KTM|KYC|LBX|LOW|MAX|NEW|ONE|ORA|PAN|PCX|PIK|PRO|QIN|RAM|RAY|RCZ|RIO|SED|SLC|SLK|SMX|SRK|SRT|SRV|SRX|SWM|SXR|SYM|TNT|TRK|TVS|TXL|TXR|UNI|UNO|WAY|WRX|XRE|XTZ|YBR|ZIP|ZOE'
  + '|CVT|GNC|TDI|TSI|MSI|AUT|MAN|XEI|XLI|SEG|GLX|GTI|LTZ|ABS|HDI|CDI|TFS|XLS|XLT|RAV|TOP|SEL|VTI|EXL|LTD|DCI|JTD|MPI|GSE|TCE|THP|HSE|CRD|TDV|GTC|SXT|STX|SVT|HEV|DSG|CAT|CAB|USD|ARS|KMS'
  + '|CON|SIN|POR|SON|LOS|LAS|UNA|MAS|DEL|QUE|HAY|SUV|MOD';
const S = '[^\\p{L}\\p{N}]{0,3}';
// Lo de antes se vuelve a poner con $1: los iPhone viejos no entienden la forma corta de decir "que no tenga antes..." y no abririan la pagina
const ANTES = '(^|[^\\p{L}\\p{N}])';
const FIN = '(?![\\p{L}\\p{N}])(?![.,][0-9])';
const NOMBRE = `(?:patente|dominio|chapa|matr[ií]cula)${S}(?:n[°ºro.]{0,3}${S})?`;
const REGLAS = [
  // Con la palabra adelante: "patente ABC 123", "Dominio: AB-123-CD"
  [`${ANTES}${NOMBRE}(?:[a-z]{2}${S}[0-9]{3}${S}[a-z]{2}|[a-z]{3}${S}[0-9]{3}|[0-9]{3}${S}[a-z]{3}|[a-z]${S}[0-9]{3}${S}[a-z]{3})${FIN}`, 'giu'],
  // Suelta y todo junto: AB123CD, A123BCD, ABC123, 123ABC (no "GLA200" ni "150CVT")
  [`${ANTES}(?:a[a-z][0-9]{3}[a-z]{2}|a[0-9]{3}(?!${NO_ES})[a-z]{3}|(?!${NO_ES})[a-z]{3}[0-9]{3}|[0-9]{3}(?!${NO_ES})[a-z]{3})${FIN}`, 'giu'],
  // Suelta y separada, en mayusculas: "AB 123 CD", "ABC-123" (no "GLA 200" ni "AT 150 CV")
  [`${ANTES}A[A-Z][ .-]{0,2}[0-9]{3}[ .-]{0,2}(?!CV|HP|KM|NM|CC|MM|DE)[A-Z]{2}${FIN}`, 'gu'],
  [`${ANTES}(?!${NO_ES})[A-Z]{3}[ .-]{1,2}[0-9]{3}${FIN}(?! ?(?:CV|HP|KM|NM|CC|MM|MIL|%))`, 'gu'],
].map(([re, f]) => new RegExp(re, f));

// "libre": texto escrito a mano (version, descripcion). En marca, modelo o color solo se saca la propia o la que dice "patente"
export function ocultarPatente(texto, dominio = '', libre = true) {
  if (!texto) return texto;
  let t = String(texto);
  const propia = String(dominio || '').replace(/[^a-z0-9]/gi, '');
  if (propia.length >= 5) t = t.replace(new RegExp(`(?:${NOMBRE})?${[...propia].join(S)}`, 'giu'), ' ');
  for (const re of libre ? REGLAS : REGLAS.slice(0, 1)) t = t.replace(re, '$1 ');
  if (t === String(texto)) return texto;
  return t.replace(/\([ ]*\)/g, ' ').replace(/ +([.,;)])/g, '$1').replace(/ {2,}/g, ' ').replace(/^[ ,;:|/-]+|[ ,;:|/-]+$/g, '');
}
export const sinPatente = (a, dominio = '') => ({
  ...a, ...Object.fromEntries(['marca', 'modelo', 'color', 'combustible', 'transmision'].map(c => [c, ocultarPatente(a[c], dominio, false)])),
  version: ocultarPatente(a.version, dominio), descripcion: ocultarPatente(a.descripcion, dominio),
});
