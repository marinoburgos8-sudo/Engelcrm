// Prompt para que una IA con navegador saque nuestros autos de MercadoLibre y Marketplace,
// sin repetir los que estan en los dos, en el formato que lee "Importar vehiculos".
import { hoy, sumarDias, fmtFecha } from './util.js';

// Decision del dueño: las publicaciones mas viejas no entran al CRM
export const DIAS_AVISO = 150;
// La misma regla para nuestros avisos y para los de los proveedores
export const reglaAntiguedad = dia => `- Hoy es ${fmtFecha(dia)}. Solo sirven los avisos publicados desde el ${fmtFecha(sumarDias(dia, -DIAS_AVISO))} inclusive (${DIAS_AVISO} días como máximo). Los más viejos quedan afuera de la planilla.
- Mirá la fecha en cada aviso ("Publicado hace..." o "Publicado el..."). No la confundas con el año del auto.
- Si dice el tiempo aproximado: hasta 21 semanas o hasta 4 meses, entra; 22 semanas o más, o 5 meses o más, queda afuera.`;
export const COLUMNAS_AVISOS = 'Dominio;Tenencia;Tipo;Marca;Modelo;Version;Año;Kilometros;Color;Combustible;Transmision;Precio;Moneda;Notas';
export const EJEMPLO_AVISOS = `;;SUV;Mercedes-Benz;GLA;200 Urban;2019;62000;Blanco;Nafta;Automática;33900;USD;
;Consigna;Pick-up;RAM;Rampage;2.0 Rebel AT9 4x4;2024;7793;Blanco;Diésel;Automática;35600;USD;`;

export const promptAvisos = (ml, mp, dia = hoy()) => `Necesito una planilla con los autos que publicó mi concesionaria en los últimos ${DIAS_AVISO} días, sin repetir ninguno.

LINKS
MercadoLibre: ${ml || '[PEGAR LINK]'}
Marketplace: ${mp || '[PEGAR LINK]'}

ANTIGÜEDAD DE LA PUBLICACIÓN
${reglaAntiguedad(dia)}
- Descartá los avisos viejos antes de buscar repetidos, y no uses sus datos. Si un auto tiene un aviso viejo y otro dentro del plazo, entra con el que está dentro del plazo.
- Si un aviso no muestra la fecha, no la adivines: incluilo y escribí en Notas "Revisar: sin fecha de publicación".

CÓMO TRABAJAR
1. Recorré todas las páginas de MercadoLibre y bajá hasta el final en Marketplace. Anotá cuántos avisos activos hay en cada uno.
2. Abrí cada aviso y leé el título, la ficha, la descripción y las fotos. No te quedes solo con el título de la lista.
3. Ignorá los avisos vendidos, pausados o finalizados, los que no son vehículos y los sugeridos de otros vendedores.
4. No inventes nada. Si un dato no está, dejalo vacío. No completes con lo que "suele traer" ese modelo.
5. No mezcles datos de un aviso con los de otro.

AUTOS REPETIDOS
- Cada auto real va en una sola fila, aunque esté en los dos sitios o publicado dos veces en el mismo.
- Es el mismo auto si coinciden marca, modelo y año, y además los kilómetros y el color son iguales o casi iguales. Confirmalo con las fotos.
- Que el precio o el título sean distintos no significa que sean dos autos.
- Si el color, los kilómetros o las fotos muestran que son dos unidades, dejá las dos filas.
- Al unir dos avisos, completá con uno lo que le falta al otro. Si se contradicen, usá la ficha de MercadoLibre y escribí en Notas "Revisar" y el dato que no coincide.
- Si no estás seguro de que sea el mismo, dejá las dos filas y escribí en Notas "Revisar: posible repetido".

QUÉ VA EN CADA COLUMNA
- Dominio: solo si la patente está escrita o se lee completa en una foto. Si no, vacío. "GLA 200", "BMW 320" o "MSI 110" son modelos o motores, no patentes.
- Tenencia: "Consigna" solo si el aviso lo dice. Si no, vacío.
- Tipo: Auto, Sedán, Hatchback, SUV, Pick-up, Furgón, Rural, Monovolumen, Coupé, Utilitario o Moto.
- Marca: el nombre completo (Volkswagen, no VW; Mercedes-Benz, no Mercedes).
- Modelo: solo el modelo, sin marca, motor ni versión. Ejemplos: GLA, Clase C, Serie 3, Hilux, Mamut, 208.
- Version: todo lo demás (motor, equipamiento, tracción). Ejemplos: "200 Urban", "320i Sport", "SRX 4x4 AT", "Box Refrigerado".
- Año: cuatro cifras. Es el del modelo, no el de publicación.
- Kilometros: solo números, sin puntos. "62 mil km" es 62000. Si es 0 km, poné 0.
- Color: un solo color (Gris, Blanco, Negro...).
- Combustible: Nafta, Diésel, GNC, Nafta/GNC, Híbrido o Eléctrico.
- Transmision: Manual o Automática.
- Precio: solo números, sin puntos ni símbolos. Tiene que ser el precio total, nunca un anticipo ni una cuota.
- Moneda: USD o ARS. En Marketplace el signo $ a veces es en dólares: confirmalo con la descripción y con MercadoLibre.
- Si el precio es falso (1, 123, 1111) o no se sabe la moneda, dejá Precio y Moneda vacíos y escribí en Notas "Revisar precio".
- Notas: solo los avisos de "Revisar" y, si corresponde, el anticipo o la financiación. No pongas links, teléfonos ni nombres de personas.

QUÉ ENTREGAR
1. Un archivo CSV en UTF-8, separado por punto y coma, sin puntos y coma dentro de los datos, con esta primera línea exacta:
${COLUMNAS_AVISOS}

Ejemplo de filas:
${EJEMPLO_AVISOS}

2. Aparte, fuera del CSV, una tabla de control con: auto, link de MercadoLibre, link de Marketplace, fecha o antigüedad de cada publicación y qué hay que revisar. Debajo, la lista de los avisos que dejaste afuera por viejos.

3. Un resumen: avisos en MercadoLibre, avisos en Marketplace, cuántos dejaste afuera por tener más de ${DIAS_AVISO} días, cuántos uniste por repetidos y cuántos autos quedaron.

ANTES DE ENTREGAR
Los avisos de los dos sitios, menos los que quedaron afuera por viejos y menos los repetidos que uniste, tienen que dar la cantidad de filas del CSV. Si no da, revisá qué falta o qué se repitió. Si no pudiste abrir algún aviso, decime cuál.
`;
