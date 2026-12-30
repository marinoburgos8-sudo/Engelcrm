# Memoria del proyecto — CRM de la concesionaria Engel

Este documento resume todo lo aprendido construyendo la primera version
(repositorio `Engel`, nov 2026), para arrancar un CRM nuevo desde cero con la
misma idea y mas funciones. Pegarlo entero al empezar la conversacion nueva.

---

## 1. Quien lo usa y para que

- Concesionaria de autos (y motos) en **Argentina**. Equipo chico: vendedores
  y uno o dos administradores. Todo en **español rioplatense**, fechas
  dd/mm/aaaa, plata en pesos ($ 1.234.567).
- Se usa desde la compu y **mucho desde el celular**: todo tiene que andar
  bien en pantalla chica.
- El usuario no es programador: las instrucciones tienen que ser paso a
  paso, con capturas o nombres exactos de botones. Prefiere que las cosas
  "se hagan solas" (actualizaciones, guardado, migraciones).
- Acceso **privado**: solo el equipo, con usuario y contraseña, entrando por
  un link. Nada de datos visibles al publico (salvo el catalogo nuevo, ver §6).
- **No quiere metricas por vendedor** (ranking, comisiones, etc.).

## 2. Lo que ya hacia la version 1 (mantenerlo)

### Ventas
- Cargar una venta: vendedor, cliente (nombre, contacto), fecha de venta,
  **fecha estimada de entrega**, estado (en proceso / lista / entregado /
  cancelado), notas.
- Auto vendido: **dominio** (patente argentina, formatos viejo `ABC123` y
  Mercosur `AB123CD`, y de motos), marca, modelo, año, tipo (auto/moto).
- **Tenencia**: *propio* o *consigna*. El nombre del titular / consignante es
  **opcional en los dos casos**; el contacto solo se pide en consigna.
- **Permutas**: una venta puede recibir uno o varios autos en parte de pago;
  cada permuta tiene su propia documentacion.
- Buscador por dominio con **sugerencias mientras se escribe**.
- Avisos de entregas vencidas o proximas en el panel.

### Documentacion (checklist por auto)
- Titulo, informe de dominio, multas, patentes, formulario 08, cedula,
  verificacion policial, VTV.
- Cada item tiene estado (faltante / en proceso / listo / no aplica…),
  observaciones y **archivos adjuntos** (PDF, fotos) con subida y descarga,
  y descarga en **ZIP** de todo lo de un dominio. Exportacion a CSV.
- **Autos en stock**: se pueden cargar autos del playon sin venderlos y
  llevarles la documentacion. Al venderlo, **todo lo cargado pasa a la
  venta** (el formulario de venta se completa solo al escribir el dominio,
  con un aviso). Si se borra la venta o se quita la permuta, los papeles
  vuelven al stock.

### Infracciones (multas)
- General, no multa por multa: **dominio + cantidad de infracciones por
  municipio**, estado (impaga / en gestion / pagada / anulada), **quien las
  resuelve**, y **detalles ocultos** que se abren con un boton. Sin montos.
- Lista de paginas de consulta de cada municipio: el boton "Consultar" abre
  la pagina y copia el dominio al portapapeles (casi todas tienen captcha,
  no se puede automatizar la consulta).
- El numero del menu cuenta **autos** con multas, no multas.

### Funcionamiento general
- **Guardado automatico** de todo, con cola de reintentos: no se pierde nada
  aunque se corte internet. Borradores de la venta nueva.
- **Varios usuarios a la vez**, y la pantalla se **actualiza sola** con los
  cambios de los demas (sin pisar lo que uno esta escribiendo).
- Cuando se publica una version nueva de la web, las pestañas abiertas se
  recargan solas.
- Historial / auditoria de cambios (quien cambio que y cuando).
- Roles: administrador y vendedor; usuarios activos/inactivos.
- Copia completa de los datos descargable.

## 3. Como estaba armada (v1)

- **Web estatica** (HTML + JS sin framework, modulos ES) + **Supabase**
  (Postgres, Auth, Storage privado). Sin servidor propio.
- La logica de negocio en **funciones de Postgres (RPC)** y la seguridad con
  **RLS** (`es_miembro()`, `es_admin()`). Archivos en un bucket privado con
  links firmados.
- Migraciones: un archivo `actualizar.sql` idempotente generado por script,
  que se aplica solo con una **GitHub Action** al hacer push (secreto
  `SUPABASE_DB_URL` = cadena "Session pooler"). La base informa su version
  (`version_esquema()`) y la web muestra un aviso si la base quedo atras.
- Pruebas: SQL contra Postgres local + recorrido completo en navegador
  (Playwright) con un Supabase falso.
- Hosting: Netlify → (se quedo sin creditos) → **Cloudflare Pages**.
  Base en Supabase region **São Paulo** (mas cerca de Argentina).

## 4. Lecciones aprendidas (no repetir)

1. **Supabase gratis se pausa a los 7 dias sin uso** y la web deja de andar
   (el dominio del proyecto deja de existir). Pasó en nov 2026. Solucion:
   una tarea programada que haga una consulta cada 2 dias y **avise por mail
   si falla**; y en la web, un mensaje claro ("la base no responde, entrar a
   Supabase → Restore project") en vez de "revisa tu internet".
   Se puede restaurar solo dentro de los 90 dias.
2. **Netlify cobra creditos por cada deploy**: con muchos cambios se agoto.
   Cloudflare Pages no tuvo ese problema. Agrupar cambios en pocas
   publicaciones.
3. **Fijar versiones exactas** de las bibliotecas que se cargan de un CDN
   (nunca `@2`): una version nueva puede romper la web sin tocar nada.
4. Al cambiar de proyecto de Supabase, las sesiones viejas guardadas en el
   navegador dan "No suitable key or wrong key type": guardar la sesion con
   una llave que incluya el id del proyecto y descartar sesiones invalidas.
5. Nunca subir al repositorio la clave `service_role` ni la contraseña de la
   base (solo la clave `anon`, que es publica a proposito). El repo era
   **publico**.
6. La base tiene que actualizarse sola (migraciones automaticas) y la web
   tiene que detectar si la base quedo vieja.
7. Probar todo antes de publicar: cada push a la carpeta de la base
   modificaba la base de produccion.
8. El usuario prefiere "general y rapido de cargar" antes que detalle:
   cuando algo pide muchos campos (ej. multas una por una), simplificar.

## 5. Pendiente de decidir: donde alojarlo

- El usuario aviso que **el 22 de diciembre de 2026 algo pasa a ser pago**
  (confirmar cual servicio y que plan) y busca una opcion **gratis**.
- Requisitos minimos: base de datos Postgres (o similar), usuarios con
  contraseña, almacenamiento de archivos (~1 GB al principio: escaneos de
  titulos, 08, etc.), y hosting de la web. Mas adelante, un catalogo publico.
- Antes de elegir, **verificar precios y limites vigentes** (cambian seguido)
  y que el plan gratis no se pause ni borre datos por inactividad.

## 6. Lo nuevo que se quiere agregar

La idea es la misma (CRM interno), sumando cada vez mas cosas. Lo primero:

### Catalogo publico para clientes
- Pagina publica (sin login) con los autos disponibles: fotos, marca,
  modelo, año, km, precio (o "consultar"), descripcion, boton de WhatsApp.
- **Conectado al stock del CRM**: un auto "en stock" se marca como
  *publicado* y aparece; al venderlo desaparece (o queda "vendido") solo.
  Nunca mostrar datos internos (titular/consignante, papeles, multas, costos).
- Carga manual desde el CRM (fotos y datos de publicacion).

### Publicar en MercadoLibre y Marketplace
- **MercadoLibre** tiene API oficial (developers.mercadolibre.com.ar): se
  crea una aplicacion, el usuario autoriza con OAuth su cuenta, y se pueden
  publicar/pausar/actualizar avisos de autos (categoria Autos y Camionetas)
  y leer preguntas. Requiere un pequeño servidor o funciones (ej. Supabase
  Edge Functions / Cloudflare Workers) para guardar el token y llamar a la
  API. Publicar autos en ML suele tener costo por aviso segun el plan:
  verificarlo.
- **Facebook Marketplace**: no hay una API publica abierta para publicar
  autos desde un sistema propio (la de vehiculos es para socios/catalogos y
  no en todos los paises). Verificar el estado actual; la alternativa
  realista es generar el texto y las fotos listos para copiar/pegar, o un
  catalogo de Meta (feed) si estuviera disponible en Argentina.
- Ideal: un solo lugar (el CRM) donde se cargan fotos y datos del auto una
  vez, y desde ahi se publica en el catalogo propio y en ML, y se marca como
  vendido en todos lados.

### Otras ideas posibles (a confirmar con el usuario)
- Clientes/interesados (leads) con seguimiento, de donde vinieron (catalogo,
  ML, Marketplace, Instagram, salon).
- Precio de compra y de venta, gastos por auto (solo administradores).

## 7. Forma de trabajar que funciono

- Explicar en español simple, pasos numerados, nombres exactos de botones.
- Nunca pedir contraseñas por el chat; guiar para que el usuario las pegue
  en el lugar seguro (secretos de GitHub, panel del proveedor).
- Agrupar cambios, probarlos y recien ahi publicar.
- Hacer que todo se actualice y se guarde solo.

---

## 8. Version 2 (repositorio `Engelcrm`, nov 2026)

- Misma arquitectura (web estatica + Supabase + Cloudflare Pages), pero con
  un **modelo centrado en el vehiculo**: todo auto (stock, vendido o permuta)
  es una fila de `vehiculos`; papeles, archivos, fotos cuelgan de el. Asi los
  papeles "pasan a la venta" y "vuelven al stock" sin copiar nada.
- **Interesados** con busqueda opcional (`b_*`) y coincidencias automaticas
  con el stock (panel, ficha del auto y ficha del interesado), con mensaje de
  WhatsApp armado.
- **Catalogo publico** `catalogo.html` alimentado por `catalogo_publico()`
  (security definer, unico acceso anon). Fotos en bucket publico `fotos`.
  La direccion pelada redirige al catalogo (`_redirects`); el CRM es `crm.html` (`/crm`).
- MercadoLibre / Marketplace: carga manual asistida (copiar textos, ZIP de
  fotos, link + estado del aviso, aviso si un vendido sigue publicado).
- Usuarios: el primero es admin; los demas se crean desde el CRM (signUp con
  "Confirm email" apagado) y quedan inactivos hasta que el admin los activa.
- Leccion tecnica: el guardado campo por campo NO puede usar upsert parcial
  (Postgres valida NOT NULL antes del ON CONFLICT): crear = upsert completo,
  modificar = update de los campos cambiados.
- Modo prueba (sin Supabase, datos en el navegador) para probar y para el
  recorrido automatico con Playwright.
- Pendiente: integracion real con la API de MercadoLibre (necesita app en
  developers.mercadolibre.com.ar + una funcion en Supabase/Cloudflare para
  guardar el token), precios de compra/gastos solo admin, importar datos de la v1.

## 9. Estado al 28/11/2026 (en produccion)

- **Funcionando**: Supabase (proyecto en Sao Paulo, esquema version 4) +
  Cloudflare Pages. El usuario ya entra con su administrador y otro usuario.
- **Rama de produccion**: `claude/brave-cray-eeo5fq` (todavia no existe
  `main`). Cloudflare publica esa rama y la accion "Base de datos" tambien
  corre en ella. Si se crea `main`, cambiar la rama en Cloudflare.
- Secreto `SUPABASE_DB_URL` cargado en GitHub (Session pooler). Si falla
  "password authentication failed", revisar corchetes/espacios o resetear la
  contraseña de la base (solo letras y numeros).
- Clave publica `sb_publishable_...` en `web/js/config.js` (supabase-js 2.58.0).
- Usuarios: activar en el CRM confirma el usuario en Auth (aunque "Confirm
  email" este prendido). El admin puede poner contraseña nueva desde Usuarios.
- Marca: logo en `web/img/logo-*.png`; colores azul #383d60, naranja #e9a542,
  celeste #60b3c1 (variables al principio de `estilos.css` y `catalogo.css`).
  Estilo formal, sin emojis (iconos de linea en `web/js/iconos.js`).

### Pendientes conversados
- Dominio propio (ej. engelautomotores.com.ar): ver si ya tienen uno.
- Crear la rama `main`.
- Importar datos del CRM v1 (si hay copia).
- Publicacion directa en MercadoLibre (API).
- Avisos al celular con el CRM cerrado (web push).
- Configurar "Site URL" y "Redirect URLs" en Supabase para el mail de
  recuperacion (si no se hizo).
