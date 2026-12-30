# Cambios y pedidos del CRM

Este archivo sirve para tres cosas:

1. Saber **cómo está armada la página** y qué toca cada parte.
2. Tener anotado **qué se pidió y qué se cambió**.
3. **Auditar**: confirmar que un cambio no tocó nada que no tenga que ver.

El repositorio es público: acá no van nombres, teléfonos ni datos de clientes.

---

## 1. Auditoría: qué se hace en cada cambio

1. **Antes de tocar nada**, anotar en la sección 5 el pedido y **qué pantallas deberían cambiar**.
2. Mirar en la sección 3 si se toca una **pieza compartida**: ahí dice qué otras pantallas la usan.
3. Hacer el cambio y correr todas las pruebas.
4. Correr la **auditoría visual**, que compara todas las pantallas de antes y de ahora, en compu y en celular:
   - `node tests/auditar.mjs` (compara con lo último guardado)
   - `node tests/auditar.mjs <versión> <carpeta>` (compara con otra versión y guarda las fotos de antes y ahora)
5. Comparar la lista con la del paso 1. **Si cambió una pantalla que no estaba prevista**, se corrige o se le avisa al dueño antes de publicar.
6. Releer la sección 4 (decisiones del dueño) y confirmar que no se deshizo ninguna.
7. Anotar el resultado en la sección 5 y contarle al dueño qué pantallas cambiaron.

La auditoría mira cómo se ve cada pantalla al abrirla, en modo claro. **No** mira ventanas que se abren con un toque,
el modo oscuro ni lo que pasa al guardar: eso lo cubren `tests/recorrido.mjs` y la revisión a mano.

---

## 2. Cómo se compone la página

| Menú | Qué se ve | Archivo (`web/js/vistas/`) |
|---|---|---|
| **Panel** | 1° resumen (4 recuadros), 2° "Para hacer" (un cuadradito por cliente y, si hay, entregas, papeles y avisos), 3° accesos rápidos y link del catálogo | `panel.js` |
| **Vehículos** | Lista del stock propio y en consigna, con filtros y CSV | `vehiculos.js` |
| Ficha de un auto | Datos, Papeles, Catálogo y publicación, Interesados | `vehiculo.js` |
| **Ventas** | Lista de ventas; ficha con entrega, papeles y permutas | `ventas.js`, `venta.js` |
| **Proveedores** | Autos de otras concesionarias, ordenados por coincidencias; carga por aviso o archivo | `proveedores.js` |
| **Oportunidades** | Cliente y auto que coinciden, con WhatsApp, estado, fecha y notas | `oportunidades.js` |
| Control (solo administradores) | Si cada vendedor vio y atendió sus oportunidades | `control-oportunidades.js` |
| **Interesados** | Lista de clientes que compran o venden, con la fecha para contactar | `interesados.js` |
| Ficha del cliente | 1° autos que coinciden, 2° historial, 3° datos, 4° qué busca | `interesado.js` |
| **Equipo** | Día por día, qué tiene para hacer y qué hizo cada persona, como lista o como mapa | `equipo.js` |
| **Infracciones** | Multas por dominio y municipio; lectura de PDF | `infracciones.js` |
| **Catálogo** | Qué está publicado y dónde | `catalogo.js` |
| Fotos de varios autos | Prompt para bajar las fotos de los avisos y subida de todas las carpetas juntas | `fotos.js` |
| **Historial** | Quién cambió qué y cuándo | `historial.js` |
| **Ajustes** | Datos de la concesionaria, municipios, copia completa, importar | `ajustes.js`, `importar.js` |
| **Usuarios** | Altas, roles y a quién ve cada uno en Equipo | `usuarios.js` |
| Mi cuenta | Contraseña y sesiones abiertas | `cuenta.js` |
| Catálogo público (sin usuario) | Lo que ven los clientes | `web/catalogo.html`, `catalogo-publico.js`, `css/catalogo.css` |

La base de datos está en `supabase/actualizar.sql`. Los aspectos técnicos, en el `README.md` y en `docs/MEMORIA.md`.

---

## 3. Piezas compartidas (si se tocan, revisar todo lo que las usa)

| Pieza | Qué hace | Dónde se nota |
|---|---|---|
| `css/estilos.css` | Colores, tamaños y formas | **Todas** las pantallas |
| `negocio.js` | Qué coincide con qué, estados de los autos, mensajes de WhatsApp, responsable del auto | Casi todas |
| `oportunidad-ui.js` | La tarjeta cliente ↔ auto | Oportunidades, ficha del cliente, ficha del auto (Interesados), Proveedores |
| `seguimiento.js` | La ventana de un cliente y la de "¿Cómo quedó?" | Panel, Equipo (solo mirar), ficha del cliente y toda tarjeta de coincidencia al pasarla a "Contactado" o "Negociando" |
| `agenda.js` | A quién contactar y cuándo | Panel, Equipo y la fecha en Interesados |
| `contactos.js` | Historial de contactos y descartar clientes | Panel, Interesados, ficha del cliente, Oportunidades, Equipo |
| `equipo.js` | Qué hizo y qué tiene para hacer cada persona | Equipo y los avisos de actividad |
| `componentes.js` | Campos, calendario, papeles y fotos | Todas las fichas |
| `util.js` | Fechas (hora de Argentina), plata, ventanas, avisos | Todas las pantallas |
| `datos.js` | Guardado automático | Todas las pantallas |
| `app.js` | Menú, ingreso y contadores | Todas las pantallas |
| `marcas.js` | Lista de marcas y modelos, errores de tipeo y qué tipo de vehículo es cada modelo | Coincidencias, carga de autos y de clientes, Importar, Proveedores |
| `entender.js` | Entiende lo que se escribió: "Hilux o Amarok", "VW", "cualquiera", "una camioneta" | Todas las coincidencias |
| `revisar.js` | Detecta datos que parecen un error y ofrece el arreglo. Nunca cambia nada solo | Ficha de un auto, ficha del cliente, "Datos para revisar" en Vehículos e Interesados, Importar, WhatsApp en Ajustes |
| `patentes.js` | Saca las patentes de los textos (igual que `ocultar_patente` en la base) | Catálogo público, textos para publicar y mensajes a compradores |

---

## 4. Decisiones del dueño (no deshacer)

**Forma de trabajar**
- Respetar la estructura y el estilo que ya tiene la página. Que sea prolijo, práctico y se entienda.
- Todo tiene que verse bien en el **celular** y en modo **oscuro**.
- Si pide ver ideas primero, mostrar imágenes y esperar la elección antes de cambiar el CRM.
- El texto no tiene que saltar ni cambiar de formato al pasar de un menú a otro.

**Contactos y panel**
- El Panel va en este orden: los 4 recuadros, un **único** "Para hacer" y, al final, los accesos. No volver a separar los clientes
  de las otras tareas. Si no hay entregas, papeles ni avisos, esa parte no aparece.
- Lo más cercano en el tiempo va primero. Al entrar solo está abierto el de hoy; los demás se abren al tocarlos.
- Quien ya fue contactado, o tiene fecha para más adelante, **no** sigue apareciendo para hoy. Vuelve solo si después de la charla
  entró otro auto que le sirve.
- **Atrasado** es solo quien tiene una fecha **puesta por el equipo** que ya pasó. Quien coincide y nadie contactó va en su propio
  grupo ("Con coincidencias, sin contactar", lo cargado último arriba), pasa a "hoy" el día programado y, si ese día nadie lo contacta, vuelve
  a su grupo. Cada cliente está en un solo grupo. Si tiene una fecha puesta, un auto nuevo no la adelanta: dice "1 nuevo".
- Una coincidencia nueva se programa sola para el **próximo día hábil** (lunes a viernes, sin feriados nacionales), nunca para el
  mismo día. Al cargar un auto salta un aviso con todos los clientes que coinciden.
- Cada contacto queda en el historial con su fecha y la nota de cómo terminó.
- Un cliente descartado desaparece hasta que haya una coincidencia nueva.
- Una coincidencia descartada **se elimina**: no se ve en ninguna pantalla y no hay filtro ni botón para verla. Solo se puede
  tocar "Deshacer" en el momento. En la base queda la marca `descartada`, porque si se borrara volvería a aparecer sola.
- Se contacta **a la persona, una vez**, no por cada coincidencia: la ventana del cliente tiene un solo WhatsApp y debajo los 4
  botones de cómo quedó. Con una charla deja de aparecer para hoy por todas las coincidencias que tenía hasta ese momento.
- Después de hablar con un cliente, la ventana "¿Cómo quedó?" deja **siempre** escribir en qué terminó la charla y poner fecha,
  tenga o no autos que coincidan. Corregir qué busca va después y es opcional.
- Se puede seguir con uno o varios autos; los que no se eligen se eliminan de ese cliente.
- Que ningún auto le sirva **no** borra al cliente ("Le sigo buscando"). Solo sale de Interesados con "Ya no busca".
- La fecha se pone en cada combinación. El recordatorio general se ofrece solo si no hay coincidencias pendientes.

**Ficha del cliente**
- Primero los autos que coinciden; después, el resto.

**Responsable del auto**
- Solo los autos **en consigna** (y los de un particular que quiere vender). Los de **stock propio no llevan responsable**.
- La leyenda va chica y sin la frase de consultar antes de escribirle al consignante.

**Equipo**
- Se llama Equipo, no "supervisión". Muestra qué hizo y qué tiene que hacer cada uno, sin tono de control.
- Sin rankings ni métricas para comparar vendedores.
- El mapa es un agregado: la lista no se saca. En el mapa no se dibujan las coincidencias; se ven al tocar el cliente.
- Al tocar un cliente se abre una vista previa **solo para mirar**: sin WhatsApp, sin los botones de cómo quedó y sin acceso a la ficha.

**Proveedores**
- Sus coincidencias se ven **solo en el menú Proveedores**. No cuentan para contactar clientes: ni en el Panel, ni en Equipo,
  ni en la ficha del cliente, ni en Oportunidades y su Control. Tampoco hacen volver a un cliente descartado.
- No van a nuestro catálogo: ni en la pantalla Catálogo ni en el que ven los clientes.
- Dominio siempre vacío, menos de US$ 35.000, publicaciones de hasta 150 días, un solo precio, sin repetidos.
- Arriba, los autos con más coincidencias.

**Nuestros avisos (MercadoLibre y Marketplace)**
- Solo se sacan publicaciones de hasta 150 días. Un auto que está en los dos sitios va una sola vez.

**Catálogo de los clientes**
- La patente (dominio) no se ve nunca: ni como dato ni escrita en un texto.
- Está aparte del CRM: la dirección pelada y las que no existen nunca muestran el CRM, y el catálogo no tiene ningún link al CRM.

**Seguridad**
- Ingreso solo con contraseña: sin verificación en dos pasos ni trabas.
- Nunca pedir contraseñas por chat ni subir claves al repositorio.

---

## 5. Registro de pedidos y cambios

Lo más nuevo arriba. En cada uno: qué se pidió, qué cambió y qué pantallas toca.

### 30/12/2026 — Auditoría completa: funcionamiento, fugas, acceso, carga de datos y coincidencias
- **Pedido:** auditar que todo funcione, que no se escape información, el acceso al CRM, la carga de datos, las coincidencias, que se
  entienda bien lo que busca cada interesado y la precisión.
- **Pantallas previstas** (al abrirlas, con datos bien cargados, se tienen que ver igual):
  - **Vehículos** e **Interesados**: opción nueva "Datos para revisar" en el filtro. **Ficha de un auto** y **ficha del cliente**: aviso
    debajo del dato, solo si parece un error.
  - **Cargar vehículo** y **Nuevo interesado**: avisan si ya está cargado. **Nueva venta**: pregunta si es el interesado con ese teléfono;
    un auto ya vendido puede volver a entrar en permuta.
  - **Una venta**: al cancelarla o borrarla pregunta por el cliente y por la permuta; texto de "Borrar venta"; la fecha no puede quedar vacía.
  - **Importar** (datos raros y moneda en la vista previa), **Infracciones** (a mano no se duplican), **Historial** (nombres claros y "Ver
    más antiguos"), **Usuarios** (al activar a alguien pide contraseña nueva), **Ajustes** (avisa si el WhatsApp está incompleto).
  - **Ingreso al CRM**: avisa si la sesión se cerró o si el link del mail venció. **Mi cuenta**: qué pasa con lo que falta guardar.
  - **Oportunidades** y **Proveedores**: si hay más de 50 coincidencias, se muestran de a 50 con el botón "Ver 50 más".
  - Todos los buscadores, las planillas CSV y los textos para publicar. Donde se listan coincidencias pueden aparecer las que antes no se
    reconocían y salir las que no tenían nada en común.
- **Cambió, acceso:**
  - Nadie puede registrarse por afuera: la base rechaza a quien no habilitó un administrador desde "+ Nuevo usuario". Antes quedaba creado
    sin activar, y se podía activar con una contraseña que no puso el equipo; ahora al activar se pone una nueva.
  - Si la sesión se cierra, los datos dejan de verse en el momento y se avisa. Lo que faltaba guardar espera a que entre la misma persona:
    antes podía salir con el nombre de otra.
- **Cambió, fuga de información:**
  - La patente escrita en la versión o la descripción se iba en los textos de MercadoLibre, Marketplace y WhatsApp a compradores.
  - Las fotos se subían con lo que les agrega el celular (lugar, fecha, equipo). Las que ya estaban subidas no se tocaron.
  - Una planilla CSV podía llevar una fórmula escondida en un nombre. Los registros de GitHub, que son públicos, mostraban cantidades.
- **Cambió, guardado:** un corte de internet, un error de la base o dos pestañas abiertas podían perder o trabar cambios. Los archivos de un
  auto se borran recién cuando la base confirma. Al volver la conexión se trae todo de nuevo.
- **Cambió, velocidad:** con muchas coincidencias nuevas juntas (por ejemplo, después de importar) el CRM quedaba trabado al abrir: por cada
  aviso volvía a calcular todas. Ahora mira solo la que cambia, y lo que se carga de golpe viaja junto en vez de uno por uno. Las listas
  abren entre 4 y 6 veces más rápido (medido con 200 autos y 500 clientes en un celular lento simulado).
- **Cambió, carga de datos:** "80.000" se leía 80; "18" en el año; "35.600 USD" sin moneda quedaba en pesos; teléfonos con 15 o sin
  código de área daban un WhatsApp que no existe; "BMW 320" se tomaba como patente; el importador podía pisar datos y repetir ventas.
- **Cambió, coincidencias:** se entiende "Hilux o Amarok", "Toyta", "VW Gol", la marca y el modelo en un solo campo, "cualquiera",
  "blanco o gris" y el modelo con la marca equivocada. Ya no coincide un cliente que solo cargó datos que al auto le faltan.
- **Cambió, precisión:** el número de Interesados cuenta lo mismo que el Panel; fechas de noche con el día de Argentina; una venta cancelada
  devuelve el auto, y también al cliente si sigue buscando; los buscadores aceptan varias palabras y el teléfono escrito de otra forma.
- **Base de datos:** versión 17 (`altas`, `ventas.auto_volvio`). No borra ni cambia nada de lo cargado.
- **Para que decida el dueño:** cualquier vendedor activo puede bajar las planillas CSV, ver todo el Historial y borrar.
- **No se pudo mirar desde acá:** el sitio publicado, los datos reales, las fotos ya subidas y un iPhone de verdad.
- **Auditoría:** cambiaron 4 de 29: Una venta (el texto de "Borrar venta") y, en el celular, la casilla "Archivado" de la ficha de un auto
  propio, de uno en consigna y de un proveedor, que se achicaba. Las otras 25, iguales.
- **Pruebas nuevas:** `tests/guardado.mjs`, `tests/motor.mjs`, `tests/carga.mjs`, `tests/numeros.mjs` y `tests/revisar.mjs`.

### 30/12/2026 — Catálogo de los clientes: rediseño, aparte del CRM y sin patentes
- **Pedido:** mejorar cómo se ve y cómo está armado el catálogo; que borrando `/catalogo` de la dirección no se llegue al CRM; que la
  patente no se vea de ninguna forma.
- **Pantallas previstas:** **Catálogo público** (lista y ficha) y **Catálogo** (solo el espacio debajo de "Cargar fotos de varios autos").
- **Direcciones:** la pelada (`/`) ahora lleva al catálogo y el CRM está en `/crm` (`web/crm.html`). Una dirección que no existe muestra
  "Esta página no existe". Los accesos guardados del equipo (`/#/panel`) y los links del mail para cambiar la contraseña siguen entrando
  (`web/js/entrada.js`). El CRM se sigue protegiendo con usuario y contraseña: la dirección no es la llave.
- **Lista:** portada con buscador, botones por tipo con la cantidad, filtros nuevos (precio y transmisión), en el celular los filtros se
  abren con un botón, primero los autos con fotos. Al volver de un auto, la lista queda donde estaba.
- **Ficha:** precio y consulta siempre a mano, características, descripción y otros autos parecidos.
- **Patentes:** la base borra la patente de los textos que manda al catálogo (`ocultar_patente`) y la página lo repite
  (`web/js/patentes.js`). No tapa la que se vea dentro de una foto.
- **Auditoría:** cambiaron Catálogo público y Catálogo; 27 iguales.
- **Prueba nueva:** `tests/patentes.mjs`; `tests/seguridad.mjs` controla que el CRM no vuelva a la dirección pelada.

### 30/12/2026 — Los autos de proveedores no van al catálogo
- **Pedido:** que en Catálogo no aparezcan los autos de los proveedores, porque no son nuestros.
- **Pantallas previstas:** **Catálogo** (dejan de listarse). En la ficha de un auto de proveedor ya no está "Mostrar en el catálogo".
- **Cambió:** tampoco salen en el catálogo público, aunque alguno hubiera quedado publicado (lo controla la base, `catalogo_publico`),
  ni se manda su link por WhatsApp. No se borró ningún auto.
- **Auditoría:** cambió solo Catálogo; 28 iguales.

### 30/12/2026 — Fotos de varios autos juntos
- **Pedido:** sacar las fotos de los avisos para armar el catálogo (eligió: bajarlas desde su navegador y subirlas todas juntas).
- **Pantallas previstas:** **Catálogo** (un botón nuevo) y una pantalla nueva, **Fotos de varios autos** (`fotos.js`).
- **Cómo:** el CRM arma el prompt con los autos propios y en consigna que no tienen fotos; cada uno lleva el nombre de su carpeta con un
  código (`engel-xxxxxxxx`). Al subir las carpetas o el ZIP, se reconoce el auto por ese código o por la patente; si no, se elige a mano.
- **Cuidados:** nada se sube sin ver la vista previa. Los que ya tienen fotos vienen sin tildar. Mostrar en el catálogo es opcional.
  Los autos de proveedores no entran: sus fotos son de ellos.
- **Prueba nueva:** `tests/fotos.mjs`. **Auditoría:** cambiaron Catálogo y la pantalla nueva; 27 iguales. No cambió la base de datos.

### 30/12/2026 — También 150 días en proveedores
- **Pedido:** el mismo límite de 150 días en el pedido para sacar los autos de los proveedores.
- **Pantallas previstas:** solo la ficha de un **proveedor** (la línea que explica qué se carga).
- **Cambió:** **Copiar pedido para Claude** incluye la fecha límite del día. La regla es una sola, en `web/js/pedido-avisos.js`.
  Al pegar la respuesta entera, los comentarios de abajo de la tabla ya no se leen como autos.
- **Auditoría:** cambió solo la ficha de un proveedor; 27 iguales. No cambió la base de datos.

### 30/12/2026 — Solo avisos de hasta 150 días
- **Pedido:** que la extracción tome publicaciones de 150 días como máximo, para que no entren autos viejos al CRM.
- **Pantallas previstas:** solo **Importar vehículos** (el prompt y una línea que lo aclara).
- **Cambió:** **Copiar prompt** pone la fecha límite del día en que se copia. Los avisos más viejos se descartan antes de unir repetidos;
  los que no muestran fecha quedan con "Revisar: sin fecha de publicación" en Notas. No borra autos ya cargados.
- **Auditoría:** cambió solo Importar vehículos; 27 iguales. No cambió la base de datos.

### 30/12/2026 — Prompt para sacar nuestros autos de los avisos
- **Pedido:** tener en la página, para copiar y pegar, el prompt que saca los autos de MercadoLibre y Marketplace sin repetir.
- **Pantallas previstas:** solo **Importar vehículos** (una tarjeta nueva arriba de todo).
- **Cambió:** se pegan los dos links una vez (quedan guardados para los administradores) y **Copiar prompt** los incluye. El texto está en
  `web/js/pedido-avisos.js`; si cambian las columnas del importador, cambiar también ese archivo. Los links no van al repositorio.
- **Auditoría:** cambió solo Importar vehículos; 27 iguales. No cambió la base de datos.

### 30/12/2026 — Importador: ni patentes inventadas ni autos repetidos
- **Pedido:** que al importar no confunda modelos con patentes ("BMW 320", "GLA 200") y que avise si un auto sin patente ya parece cargado.
- **Pantallas previstas:** ninguna al abrirlas. Cambia **Importar vehículos** después de elegir el archivo.
- **Patente:** si el archivo trae columna de patente, sale solo de ahí (vacía = sin patente). Si no trae, se busca en el texto, pero
  sin tomar marcas, modelos ni links. "Peugeot 2008" ya no se lee como año.
- **Repetidos:** un auto sin patente se compara con los cargados (menos los de proveedores) y con el resto del archivo por marca,
  modelo, año, kilómetros y color. Los parecidos se listan y **no se cargan**, salvo que se marque "Cargar igual".
- **Prueba nueva:** `tests/importar.mjs`. **Auditoría:** 28 iguales. No cambió la base de datos.

### 30/12/2026 — Autos en consigna cargados ese día, sin responsable
- **Pedido:** que ninguno de los autos recién cargados tenga responsable (confirmó: todos los de ese día).
- **Cómo:** una corrección por única vez en la base (24 autos); después se sacó de `supabase/actualizar.sql`. No cambió ninguna pantalla ni la
  regla general: quien carga un auto en consigna sigue quedando como responsable.

### 29/12/2026 — Marca KYC
- **Pedido:** agregar KYC con sus modelos. Se venden acá el Mamut (pick-up; cabina simple, doble y box son versiones) y el furgón V7.
- **Pantallas previstas:** ninguna al abrirlas; cambian las sugerencias de marca y modelo. En Vehículos, un "Mamut Box Refrigerado" que
  se cargue o importe desde ahora queda con modelo "Mamut" y versión "Box Refrigerado". Los ya cargados no se tocan.
- **De paso:** la lista de sugerencias (marca, modelo y buscador de dominio) se cerraba sola al salir y volver enseguida al campo.
- **Auditoría:** 28 iguales. No cambió la base de datos.

### 29/12/2026 — El grupo nuevo se ve siempre
- **Pedido:** el dueño no veía "Con coincidencias, sin contactar" en su Panel. Se escondía si estaba vacío; ahora va siempre, aunque diga 0.
- **Pantallas previstas:** Panel.
- **Auditoría:** 28 iguales (en los datos de prueba el grupo ya tenía clientes); el grupo en 0 lo cubre el recorrido.

### 29/12/2026 — Grupo "Con coincidencias, sin contactar"
- **Pedido:** un grupo en el Panel con los clientes que tienen coincidencias y nadie contactó: por autos cargados hace poco o porque
  no tienen fecha asignada.
- **Pantallas previstas:** Panel; Interesados (ya no dice "Atrasado" si nadie le puso fecha) y Equipo (los nombra aparte).
- **Auditoría:** cambió Panel, prevista; 27 iguales. Interesados y Equipo cambian según los datos y se revisaron a mano. No cambió la base de datos.

### 29/12/2026 — Tipo "Camioneta · Furgón"
- **Pedido:** agregar la categoría camioneta furgón.
- **Pantallas previstas:** las que tienen el selector de tipo (Vehículo, Interesado, cargar vehículo, permuta) y el filtro del catálogo.
  Al abrirlas se tienen que ver igual, salvo la ficha de quien busca "Camioneta", que ahora dice "(pick-up, SUV o furgón)".
- **Coincidencias:** quien busca furgón también ve los utilitarios (Master, Sprinter… ya estaban cargados así), y quien busca
  utilitario o camioneta también ve los furgones. No se cambió el tipo de ningún vehículo ya cargado.
- **Base de datos:** versión 16 (acepta el tipo nuevo).
- **Auditoría:** 28 iguales. Al subir la versión de la base hay que subirla también en `web/js/db-demo.js`: si no, el modo prueba
  muestra el aviso de base desactualizada en todas las pantallas.

### 29/12/2026 — El Panel abre solo "Clientes para hoy"
- **Pedido:** al entrar se abrían todos los grupos; que se abra solo el de hoy y los otros cuando se los toca.
- **Pantallas previstas:** Panel.

### 29/12/2026 — Aviso al cargar un auto y contacto programado
- **Pedido:** que no aparezca para contactar hoy alguien recién cargado, o con el que se habló ayer sin que hayan entrado más autos.
  Al agregar un auto, que salte una notificación con quiénes coincide y se programe solo el contacto para el próximo día hábil.
  Después aclaró: si no se le puso fecha para volver a contactarlo, no vuelve a aparecer; si se le puso, aparece ese día.
- **Pantallas previstas:** Panel, Interesados (la fecha programada), Equipo y Control (el texto), y la ventana "¿Cómo quedó?" (botón "Sin fecha").
- **Auditoría** (junto con el pedido de los grupos): cambiaron Panel, Interesados y Control, las previstas; 25 iguales. No cambió la base de datos.

### 29/12/2026 — Un solo contacto por cliente
- **Pedido:** no hay que contactar a alguien por cada una de sus coincidencias: un botón para contactarlo y después los 4 botones
  según qué surgió de la charla, además de la nota.
- **Cambio:** la ventana del cliente muestra las coincidencias (3 a la vista y "Ver más"), un solo "Contactar por WhatsApp" que nombra
  hasta 3 autos, y los botones de qué surgió; al tocar uno se abre la nota y la fecha. Se fueron "Escribir por WhatsApp" y "Ya
  lo contacté" de cada auto. Cualquier charla posterior a la coincidencia alcanza para que no siga apareciendo para hoy. Al
  seguir con autos arrancan todos tildados. No cambió la base de datos.
- **Pantallas previstas:** Panel (la ventana del cliente y quién aparece para hoy) y Equipo (lo que falta hacer).
- **Auditoría:** las 28 pantallas se ven igual al abrirlas; cambia la ventana del Panel, revisada a mano en claro, oscuro y celular.

### 29/12/2026 — Mapa en Equipo
- **Pedido:** agregar en Equipo un mapa conceptual: qué debe hacer cada persona, y que cada flecha diga lo que hizo con cada
  cliente. Las coincidencias, ocultas. Después: primero el nombre del cliente y después lo que hizo, en qué quedó y si eligió
  un auto para avanzar. Se **agrega**: lo que ya está no se reemplaza.
- **Cambio:** en Equipo, botones "Lista" (lo de siempre, se abre así) y "Mapa". El orden es persona → cliente → qué hizo
  con él, en qué quedó, con qué auto siguen y cuándo vuelve a hablarle; punteada si falta contactarlo. Se ven hasta 12 clientes por persona y el resto con un botón. Cada uno elige la
  vista y queda recordada en ese navegador. No cambió la base de datos.
- **Pantallas previstas:** Equipo.
- **Auditoría:** cambió solo Equipo (los dos botones nuevos); las otras 27 quedaron iguales.

### 29/12/2026 — Orden del Panel
- **Pedido:** que el Panel tenga un orden lógico: los 4 recuadros no van debajo de los clientes, y "Para hacer" no tiene que ser
  un recuadro aparte si ya están los clientes para contactar (unirlos o sacar uno).
- **Cambio:** primero los 4 recuadros; después un solo "Para hacer" con los clientes (atrasados, hoy, próximos días) y, solo si
  hay, un grupo "Entregas y papeles" (también avisa de publicaciones de autos vendidos); al final, accesos rápidos y catálogo.
- **Pantallas previstas:** Panel.
- **Auditoría:** por este pedido cambió solo el Panel (se publicó junto con el de proveedores, acá abajo).

### 29/12/2026 — Los autos de proveedores, solo en el menú Proveedores
- **Pedido:** que en las coincidencias para contactar no aparezcan las de los proveedores: van únicamente en el menú Proveedores.
- **Cambio:** dejan de contarse en el Panel, Equipo, las ventanas de contacto, la fecha de Interesados y Control. Se quitó de la
  ficha del cliente la nota "hay autos de proveedores que coinciden". En Proveedores todo sigue igual; si ahí se marca
  "Contactado", la ventana trata solo ese auto y la fecha queda en el cliente. No cambió la base de datos.
- **Pantallas previstas:** Panel, Equipo, ficha del cliente que compra, Interesados (fecha y regreso de descartados) y Control.
- **Auditoría:** cambiaron Panel, Control y ficha del cliente que compra; las otras 25 quedaron iguales. Ninguna no prevista.

### 29/12/2026 — Las coincidencias descartadas se eliminan
- **Pedido:** que las coincidencias descartadas se eliminen directamente, sin filtro para verlas.
- **Cambio:** al elegir "Descartada" la tarjeta se va en el momento, con "Deshacer" por 8 segundos. Dejan de verse y de contarse
  en todos lados. Si se vuelve a activar un cliente descartado, vuelven los autos que se habían ido con él.
- **Pantallas previstas:** Oportunidades, Seguimiento por vendedor, ficha del cliente, ficha del auto (Interesados), contador
  de interesados en Vehículos y en Proveedores, Oportunidades de Proveedores.
- **Auditoría:** cambiaron Vehículos (contador), Oportunidades, Seguimiento por vendedor y ficha del cliente. Ninguna no prevista.

### 29/12/2026 — Ventana al contactar, panel con cuadraditos y Equipo por día
- **Pedido:** al marcar que se contactó a alguien y se sigue, que se abra una ventana en el centro para anotar cómo terminó
  la charla y cuándo volver a contactar. En el Panel, un cuadradito por cliente que al tocarlo muestre sus coincidencias.
  Que el administrador vea qué tiene que hacer cada vendedor cada día y qué hizo.
- **Agregado:** en la ventana, elegir con qué auto o autos se sigue (los no elegidos se eliminan de ese cliente), o "Le sigo
  buscando" (ninguno le sirve, pero el cliente sigue activo), o "Ya no busca" (recién ahí sale de Interesados).
- **Agregado:** en Equipo, el administrador toca un cliente de "Tiene para hacer" y ve lo mismo que el responsable (datos,
  última charla y autos), pero **solo para mirar**: sin WhatsApp, sin "Ya lo contacté" y sin acceso a la ficha desde ahí.
- **Agregado:** cliente sin coincidencias (o con todas descartadas) al que se contacta para saber si sigue buscando: en el
  Panel dice "Ver si sigue buscando", y la ventana ofrece "Sigue buscando" (se puede corregir qué busca), "No contestó" y
  "Ya no busca", con plazos más largos (1 semana, 15 días, 1 mes).
  **Tenga o no autos, siempre** se puede escribir en qué quedó la charla y poner fecha para volver a contactar: van primero
  en la ventana, y corregir qué busca va después y es opcional.
- **Aprobado** por el dueño ("Aplicar todo") después de ver las ideas en imágenes, y aplicado completo.
- **Cambio:** pieza nueva `seguimiento.js` con las dos ventanas. Se abren desde el Panel, desde "Registrar contacto" en la
  ficha del cliente y al pasar una coincidencia a "Contactado" o "Negociando". Después de guardar se puede tocar "Deshacer"
  por 10 segundos. El estado "Contacté a ambos" pasó a llamarse "Contactado". No cambió la base de datos.
- **Pantallas previstas:** Panel, Equipo, Oportunidades, ficha del cliente y ficha del auto (Interesados). Por el nombre del
  estado, también Proveedores (oportunidades) y Seguimiento por vendedor.
- **Auditoría:** al abrirlas cambiaron Panel, Equipo y ficha del cliente; las otras 23 quedaron iguales. En Oportunidades, ficha
  del auto y Proveedores solo cambia el nombre del estado en la lista y la ventana al elegirlo. Ninguna no prevista.

### 29/12/2026 — Archivo de cambios y auditoría
- **Pedido:** tener un archivo con los pedidos, los cambios y cómo se compone la página, y auditar en cada cambio.
- **Cambio:** este archivo, `tests/auditar.mjs` y `CLAUDE.md`. **Pantallas que cambiaron:** ninguna.

### 28/12/2026 — Responsable del auto
- Cada auto en consigna tiene un responsable (al principio, quien lo cargó). Base versión 15.
- Después: leyenda más chica, sin la frase del consignante, y sin responsable en los autos propios.
- **Pantallas:** Panel, Vehículos, ficha del auto, ficha del cliente, Oportunidades, Control, Historial.

### 28/12/2026 — Ficha del cliente
- Primero los autos que coinciden, con accesos al resto. Recordatorio general solo sin coincidencias pendientes.
- **Pantallas:** ficha del cliente.

### 23/12/2026 — Proveedores
- Autos ordenados por cantidad de coincidencias. Reemplazar los autos de un proveedor con un archivo, sin repetidos.
- **Pantallas:** Proveedores.

### 14 al 16/12/2026 — Panel, agenda y aspecto
- Panel "A quién contactar" con el auto enlazado y lo más próximo primero; grupos que se abren y se cierran.
- Fecha por combinación (base versión 14). Quien ya fue contactado deja de aparecer para hoy.
- Interesados con la fecha más grande. Modo oscuro mejorado y texto estable. Fechas con la hora de Argentina.
- Papel "Peritaje" en la documentación. Equipo más claro.

### 10 y 11/12/2026 — Proveedores, papeles, infracciones y equipo
- Menú Proveedores. Escáner de papeles y nombres automáticos. Lectura de multas en PDF.
- Historial de contactos, mensaje de seguimiento y descartar clientes.
- Control de oportunidades para administradores. Equipo en lugar de Supervisión.

### 1 al 4/12/2026 — Rediseño y seguridad
- Rediseño general (versión 3). Base de marcas y modelos, y coincidencias por modelo.
- Vender desde el auto con permuta. Importar y deshacer. Filtros en el catálogo público.
- Controles de seguridad de la base. Ingreso solo con contraseña.

### Noviembre de 2026 — Primera versión
- Vehículos, ventas, papeles, infracciones, interesados, catálogo público, usuarios e historial.

El detalle completo de cada cambio queda en el historial del repositorio (`git log`).
