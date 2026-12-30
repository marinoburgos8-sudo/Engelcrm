# Engel CRM

CRM interno de la concesionaria más un **catálogo público** para mandarle a los clientes.

- **Vehículos**: stock, vendidos y permutas, con datos, tenencia (propio / consigna), papeles y fotos.
- **Papeles**: checklist de 9 ítems por vehículo (título, informe de dominio, multas, patentes, 08, cédula, verificación, VTV, peritaje) con archivos adjuntos y descarga en ZIP. Los papeles quedan con el auto: al venderlo pasan a la venta y, si se borra la venta, vuelven al stock.
- **Ventas**: cliente, vendedor, fechas de venta y de entrega, estado, permutas (cada una con sus papeles). Buscador de dominio con sugerencias.
- **Interesados** de dos tipos: los que **quieren comprar** (qué buscan: tipo, marca, modelo, años, km, precio, color, combustible, transmisión; **todo opcional**) y los que **quieren vender o dejar en consigna** (qué auto tienen, aunque todavía no esté en el playón). Cada uno tiene un **vendedor responsable**.
- **Oportunidades**: el sistema cruza solo a cada comprador con los autos en stock (propios o en consigna) y con la gente que quiere vender, en las dos direcciones. Al vendedor responsable le aparece la oportunidad con contador en el menú, aviso en pantalla y notificación del navegador. Cada oportunidad trae el WhatsApp ya escrito para el comprador y para el consignante / quien vende, y un estado (nueva, contactado, negociando, concretada, descartada) para que no se pierda ninguna venta ni se contacte dos veces. Si quien vende deja el auto, el botón **Ingresar al stock** lo pasa a consigna con sus datos y conserva lo hecho.
- **Seguimiento**: el Panel muestra un cuadradito por cliente para contactar. Después de hablarle, una ventana pregunta cómo quedó: con qué autos se sigue (los demás se eliminan de ese cliente), si se le sigue buscando, si no contestó o si ya no busca, con la nota de la charla y la fecha para volver a contactarlo. En **Equipo** se ve, día por día, qué tiene para hacer y qué hizo cada persona.
- **Infracciones**: dominio + cantidad por municipio, estado, quién las resuelve y detalles ocultos. Botón "Consultar" que abre la página del municipio y copia el dominio.
- **Catálogo público** (`/catalogo`): autos publicados con fotos, precio (o "Consultar"), filtros y botón de WhatsApp. Al vender un auto desaparece solo. Nunca muestra dominio, titular, papeles ni multas.
- **MercadoLibre y Marketplace**: por ahora carga manual asistida: botones para copiar título y texto, descargar las fotos en ZIP y guardar el link y estado del aviso. El panel avisa si un auto vendido sigue publicado.
- Guardado automático con reintentos (no se pierde nada si se corta internet), varios usuarios a la vez con actualización en tiempo real, historial de cambios, roles (administrador / vendedor), copias de seguridad y exportación a CSV.

## Probarlo ya, sin instalar nada

Agregando `?demo` a la dirección (ej. `https://engelcrm.pages.dev/crm?demo`), o mientras `web/js/config.js` no tenga los datos de Supabase, el sistema funciona en **modo prueba**: los datos se guardan solo en ese navegador. En **Ajustes → Cargar datos de ejemplo** se cargan autos, una venta e interesados para ver cómo funciona.

---

## Puesta en marcha (una sola vez)

Se usan dos servicios con plan gratis:
**Supabase** (base de datos, usuarios y archivos) y **Cloudflare Pages** (la página web).

### Paso 1 — Crear el proyecto en Supabase

1. Entrar a <https://supabase.com> e iniciar sesión.
2. Tocar **New project**.
3. Nombre: `engel-crm`. Inventar una **Database Password** y guardarla en un lugar seguro (no mandarla por chat).
4. Region: **South America (São Paulo)**.
5. Tocar **Create new project** y esperar un par de minutos.

### Paso 2 — Configurar los usuarios en Supabase

1. Menú de la izquierda: **Authentication → Sign In / Providers** (o **Providers → Email**).
2. Desactivar **Confirm email** y guardar. (Así los usuarios que se crean desde el CRM pueden entrar enseguida; el email puede ser inventado.)
3. Dejar **Allow new users to sign up** activado: el CRM lo usa para crear usuarios. Es seguro porque la base **rechaza** a cualquiera que no haya dado de alta un administrador desde el CRM.

### Paso 3 — Darle a GitHub la llave de la base (para que se actualice sola)

1. En Supabase, arriba: botón **Connect**.
2. Pestaña **Connection String**, tipo **URI**, método **Session pooler**. Copiar la dirección (empieza con `postgresql://postgres.`).
3. Reemplazar `[YOUR-PASSWORD]` por la contraseña del paso 1.
4. En GitHub, en este repositorio: **Settings → Secrets and variables → Actions → New repository secret**.
5. Name: `SUPABASE_DB_URL` — Secret: la dirección del punto 3. Tocar **Add secret**.

### Paso 4 — Conectar la web con Supabase

1. En Supabase: **Project Settings → API Keys** (o **Data API**).
2. Copiar la **Project URL** (`https://xxxx.supabase.co`) y la clave **anon / publishable** (la que dice que es pública). **No** usar nunca la `service_role` / `secret`.
3. Pegarlas en `web/js/config.js`, en `SUPABASE_URL` y `SUPABASE_ANON_KEY`.

### Paso 5 — Crear las tablas

Al subir los cambios a la rama `main`, la acción **Base de datos** prueba la migración y la aplica sola.
Para correrla a mano: GitHub → pestaña **Actions** → **Base de datos** → **Run workflow**. Tiene que terminar con ✅.

### Paso 6 — Publicar la web en Cloudflare Pages

1. Entrar a <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → pestaña **Pages** → **Connect to Git**.
2. Elegir este repositorio y la rama `main`.
3. Build command: `node scripts/build.mjs` — Build output directory: `dist`.
4. **Save and Deploy**. Queda una dirección tipo `https://engel-crm.pages.dev`.
   - El CRM: `https://engel-crm.pages.dev/crm`
   - El catálogo para clientes: `https://engel-crm.pages.dev/catalogo` (también en la dirección pelada)

### Paso 6 bis — Mail de "¿Olvidaste tu contraseña?"

1. En Supabase: **Authentication → URL Configuration**.
2. **Site URL**: la dirección de Cloudflare (ej. `https://engelcrm.pages.dev`). Tocar **Save**.
3. En **Redirect URLs** → **Add URL**: la misma dirección con `/**` al final (ej. `https://engelcrm.pages.dev/**`). Guardar.

El servicio de mails gratis de Supabase manda muy pocos mails por hora y, en muchos proyectos, solo a los emails de los miembros del equipo de Supabase. Si a un vendedor no le llega el mail, un administrador le pone una contraseña nueva desde **Usuarios → 🔑 Nueva contraseña** (no depende de mails).

### Paso 7 — Primer usuario (administrador)

1. En Supabase: **Authentication → Users → Add user → Create new user**. Poner email y contraseña y tildar **Auto Confirm User**.
2. Ese primer usuario queda como **administrador**. Entrar al CRM con él.
3. Los demás se crean **solo desde el CRM**: **Usuarios → + Nuevo usuario** (desde el panel de Supabase la base no los acepta).
4. En **Ajustes** cargar el nombre de la concesionaria, el **WhatsApp** (para el catálogo) y la dirección.

---

## Mantenimiento

- **Supabase gratis se pausa a los 7 días sin uso.** La acción **Control de la base** consulta la base cada 2 días para mantenerla activa; si la base no responde, la acción falla y **GitHub manda un mail**. Si pasa: entrar a supabase.com, abrir el proyecto y tocar **Restore project** (se puede hasta 90 días después).
- GitHub apaga las acciones programadas si el repositorio pasa 60 días sin cambios: si llega un mail avisando eso, entrar a **Actions → Control de la base → Enable workflow**.
- Cada tanto: **Ajustes → Copia completa (JSON)** y guardar el archivo en la compu o en Drive.
- Cuando se publica una versión nueva, las pestañas abiertas se recargan solas (si alguien está escribiendo, aparece un aviso para actualizar).
- Agrupar cambios: cada publicación en `main` actualiza la web y, si tocó `supabase/`, la base de producción.

## Para desarrolladores

- `web/`: web estática, JavaScript sin framework (módulos ES). Las bibliotecas están copiadas en `web/vendor` con **versión fija**: no se baja nada de otros sitios.
- `supabase/actualizar.sql`: esquema completo e **idempotente** (se puede correr muchas veces). Seguridad con RLS (`es_miembro()`, `es_admin()`); sin usuario solo se pueden usar `catalogo_publico()`, `catalogo_config()` y `version_esquema()`. Si se cambia el esquema, subir `version_esquema()` y `ESQUEMA_REQUERIDO` en `web/js/config.js`.
- Pruebas: `bash scripts/probar-sql.sh` (base en Postgres local) y las de `.github/workflows/pruebas.yml`. Las principales: `node tests/recorrido.mjs` (recorrido completo en Chromium, en modo prueba, en compu y celular), `node tests/carga.mjs` (carga de datos) y `node tests/motor.mjs` (ingreso, usuarios, cortes de internet y sesiones, contra una base simulada).
- `?demo` en la dirección fuerza el modo prueba aunque Supabase esté configurado.
