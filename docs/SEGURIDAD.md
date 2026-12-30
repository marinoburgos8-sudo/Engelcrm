# Seguridad del CRM

## Qué protege a cada parte

**Datos (Supabase)**
- Solo los usuarios **activos** ven o cambian datos (reglas RLS en la base, no en la página).
- **Nadie se registra por su cuenta**: la base rechaza cualquier usuario nuevo que no haya habilitado un administrador
  desde Usuarios → *+ Nuevo usuario* (el permiso sirve para ese email, una vez y por 10 minutos).
- Al **activar** a alguien se le pone una contraseña nueva: la que tenía esa cuenta antes deja de servir.
- El ingreso es **solo con email y contraseña** (decisión del dueño: sin códigos ni apps en el celular).
- Cada pedido a la base comprueba que la **sesión siga abierta**: si un administrador cierra las sesiones de alguien,
  o lo desactiva, o le cambia la contraseña, deja de ver datos en el acto.
- **Registro de ingresos** (tabla `ingresos` + historial de Supabase): quién entró, cuándo, IP y dispositivo.
  No se puede borrar ni cambiar desde la web. Igual que el **historial de cambios** (`auditoria`).
- Archivos: las fotos solo pueden ser JPG/PNG/WebP (máx. 15 MB); los papeles, PDF o imágenes (máx. 30 MB).
  No se puede subir un programa ni una página web.
- El catálogo público solo ve marca, modelo, precio, fotos y descripción (`catalogo_publico()`), nunca titulares,
  papeles, clientes ni multas. La **patente** se saca también si alguien la escribió en el modelo, la versión o la
  descripción (en la base y otra vez en la página), y no va en los textos para publicar ni en los mensajes a compradores.
- Las **fotos** se guardan sin los datos que les agrega el celular (lugar donde se sacó, fecha, equipo) y sin el nombre original.

**Página (Cloudflare Pages, `web/_headers`)**
- *Content-Security-Policy*: la página solo ejecuta código del propio sitio y solo se conecta con Supabase.
  Aunque alguien escribiera código en un nombre o una descripción, el navegador no lo ejecuta.
- Todo el código está en el repositorio (`web/vendor`, `web/fonts`): no se baja nada de otros sitios
  (CDN, Google Fonts). `tests/seguridad.mjs` controla las huellas de esas bibliotecas.
- No se puede meter el CRM dentro de otra página (clickjacking), se fuerza HTTPS (HSTS) y se bloquean cámara,
  micrófono, ubicación, etc.
- Los links cargados a mano (aviso de MercadoLibre, municipios) solo aceptan `http`/`https`.
- Si la sesión se cierra (la cerró un administrador, venció o se salió en otra pestaña), los datos dejan de estar a la
  vista en el momento. Lo que faltaba guardar queda en ese navegador hasta que vuelve a entrar **la misma persona**.
- Las planillas CSV no pueden llevar fórmulas escondidas en un texto (Excel las ejecutaría al abrirlas).

**Controles automáticos** (GitHub Actions → *Pruebas*): `tests/seguridad.mjs` falla si alguien agrega código
de otro sitio, código dentro del HTML, debilita la política de seguridad o pone una clave secreta en `config.js`.
`supabase/pruebas/pruebas.sql` prueba las reglas de acceso (sin usuario activo no se ve nada, una sesión cerrada no sirve, el historial no se puede borrar, etc.),
`tests/motor.mjs` el ingreso y los usuarios, y `tests/patentes.mjs` que la patente no salga. Después de cada cambio en la base,
`supabase/controles/seguridad.sql` mira en la base real que no haya ninguna tabla abierta.

Los registros de GitHub Actions son **públicos** mientras el repositorio lo sea: no imprimen cantidades, emails, IP ni datos de clientes.

## Si se sospecha de un acceso indebido
1. CRM → **Usuarios** → *Ingresos recientes*: mirar fechas, dispositivos e IP (las marcadas **IP nueva**).
2. Si algo no se reconoce: en la fila de esa persona, **Cerrar sesiones** y **Nueva contraseña**.
3. **Historial** del CRM: ver qué se cambió o borró y quién.
4. Cambiar las contraseñas de las cuentas externas (mail, GitHub, Supabase, Cloudflare) y activar en todas la
   verificación en dos pasos.

## Lo que se configura fuera del código (lo hace el dueño)
- **Verificación en dos pasos** en GitHub, Supabase, Cloudflare y el mail de cada administrador.
- Repositorio **privado** (GitHub → Settings → General → Danger Zone → Change visibility).
- Supabase → Authentication → *Sign In / Providers* → Email: contraseña mínima 10 caracteres.
