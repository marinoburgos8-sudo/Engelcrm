-- =====================================================================
-- CRM Engel — esquema completo de la base (Supabase / Postgres)
--
-- Este archivo es IDEMPOTENTE: se puede correr cuantas veces se quiera y
-- deja la base en la ultima version sin borrar datos. Lo aplica solo la
-- GitHub Action "Base de datos" al hacer push a main (ver README).
--
-- Si se cambia algo aca: subir VERSION_ESQUEMA (al final) y el valor
-- ESQUEMA_REQUERIDO de web/js/config.js.
-- =====================================================================

-- gen_random_uuid() viene incluido en Postgres 13+; pgcrypto se usa para las contraseñas
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Usuarios del equipo
-- ---------------------------------------------------------------------
create table if not exists public.miembros (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre  text not null default '',
  email   text not null default '',
  rol     text not null default 'vendedor' check (rol in ('admin','vendedor')),
  activo  boolean not null default false,
  creado  timestamptz not null default now()
);

-- ¿La sesion que hace el pedido sigue abierta? Si un administrador la cerro
-- (o desactivo a la persona, o le cambio la contraseña), deja de servir en el
-- acto, aunque alguien se haya copiado el token de acceso.
create or replace function public.sesion_valida() returns boolean
language plpgsql stable security definer set search_path = public, auth as $$
declare sid uuid;
begin
  if auth.uid() is null then return false; end if;
  begin sid := nullif(auth.jwt()->>'session_id', '')::uuid; exception when others then return false; end;
  return sid is null or exists (select 1 from auth.sessions s where s.id = sid);
end $$;

create or replace function public.es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.miembros where user_id = auth.uid() and activo) and public.sesion_valida();
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.miembros where user_id = auth.uid() and activo and rol = 'admin') and public.sesion_valida();
$$;

-- Altas: nadie se registra por su cuenta. Un administrador habilita el email desde el CRM (Usuarios -> + Nuevo usuario)
-- y por unos minutos se puede crear ese usuario. Sin eso la base rechaza el registro.
create table if not exists public.altas (
  email text primary key,
  vence timestamptz not null
);
alter table public.altas enable row level security;
revoke all on public.altas from anon, authenticated;

-- Cada usuario nuevo de Auth queda como miembro. El PRIMERO (se crea en el panel de Supabase) es administrador
-- activo; los demas quedan inactivos hasta que un administrador los activa.
create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare primero boolean;
begin
  primero := not exists (select 1 from public.miembros);
  if not primero then
    delete from public.altas where email = lower(new.email) and vence > now();
    if not found then raise exception 'Registro cerrado: los usuarios se crean desde el CRM'; end if;
  end if;
  insert into public.miembros (user_id, email, nombre, rol, activo)
  values (new.id, coalesce(new.email, ''), split_part(coalesce(new.email, ''), '@', 1),
          case when primero then 'admin' else 'vendedor' end, primero)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.nuevo_usuario();

-- Usuarios que ya existian antes de esta migracion
insert into public.miembros (user_id, email, nombre, rol, activo)
select u.id, coalesce(u.email, ''), split_part(coalesce(u.email, ''), '@', 1),
       case when row_number() over (order by u.created_at) = 1
             and not exists (select 1 from public.miembros) then 'admin' else 'vendedor' end,
       not exists (select 1 from public.miembros) and row_number() over (order by u.created_at) = 1
from auth.users u
where not exists (select 1 from public.miembros m where m.user_id = u.id);

-- ---------------------------------------------------------------------
-- Vehiculos: TODO auto/moto vive aca (en stock, vendido o recibido como
-- permuta). Los papeles, fotos y multas cuelgan del vehiculo, asi que al
-- venderlo "pasan a la venta" solos y si se borra la venta vuelven al stock.
-- ---------------------------------------------------------------------
create table if not exists public.vehiculos (
  id          uuid primary key default gen_random_uuid(),
  dominio     text not null default '',
  tipo        text not null default 'auto',
  marca       text not null default '',
  modelo      text not null default '',
  version     text not null default '',
  anio        int,
  km          int,
  color       text not null default '',
  combustible text not null default '',
  transmision text not null default '',
  tenencia    text not null default 'propio',
  titular     text not null default '',
  consignante_contacto text not null default '',
  notas       text not null default '',
  archivado   boolean not null default false,
  -- catalogo publico
  publicado   boolean not null default false,
  precio      numeric,
  moneda      text not null default 'ARS',
  precio_consultar boolean not null default false,
  descripcion text not null default '',
  -- otras publicaciones (carga manual del link y estado)
  ml_estado   text not null default 'no',
  ml_link     text not null default '',
  mp_estado   text not null default 'no',
  mp_link     text not null default '',
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);

-- Tipos: generales (auto, camioneta) y su detalle (hatchback, sedan, ... / suv, pickup, furgon)
alter table public.vehiculos drop constraint if exists vehiculos_tipo_ck;
alter table public.vehiculos add constraint vehiculos_tipo_ck check (tipo in
  ('auto','hatchback','sedan','rural','monovolumen','coupe','camioneta','suv','pickup','furgon','utilitario','moto'));
-- Tenencia: propio, consigna o de un proveedor (otra concesionaria; Engel lo revende)
alter table public.vehiculos drop constraint if exists vehiculos_tenencia_ck;
alter table public.vehiculos add constraint vehiculos_tenencia_ck check (tenencia in ('propio','consigna','proveedor'));
do $$ begin
  alter table public.vehiculos add constraint vehiculos_moneda_ck check (moneda in ('ARS','USD'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vehiculos add constraint vehiculos_ml_ck check (ml_estado in ('no','publicado','pausado','finalizado'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vehiculos add constraint vehiculos_mp_ck check (mp_estado in ('no','publicado','pausado','finalizado'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Proveedores: concesionarias que nos pasan sus autos para revenderlos.
-- Sus autos son filas de vehiculos con tenencia 'proveedor' y proveedor_id.
-- precio_proveedor = lo que pide la concesionaria (dato interno: nunca va al catalogo).
-- ---------------------------------------------------------------------
create table if not exists public.proveedores (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null default '',
  contacto  text not null default '',
  telefono  text not null default '',
  email     text not null default '',
  direccion text not null default '',
  notas     text not null default '',
  archivado boolean not null default false,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);
alter table public.vehiculos add column if not exists proveedor_id uuid references public.proveedores(id) on delete set null;
alter table public.vehiculos add column if not exists precio_proveedor numeric;
create index if not exists vehiculos_proveedor on public.vehiculos (proveedor_id) where proveedor_id is not null;

-- v15: responsable de cada vehiculo (a quien preguntarle por ese auto). Arranca siendo
-- quien lo cargo y se puede cambiar. Los que ya estaban se completan una sola vez, sin
-- llenar el historial de cambios (por eso se apagan los triggers en ese paso).
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'vehiculos' and column_name = 'responsable_id') then
    alter table public.vehiculos add column responsable_id uuid references public.miembros(user_id) on delete set null;
    alter table public.vehiculos disable trigger user;
    update public.vehiculos v set responsable_id = v.creado_por
      where exists (select 1 from public.miembros m where m.user_id = v.creado_por);
    alter table public.vehiculos enable trigger user;
  end if;
end $$;
alter table public.vehiculos alter column responsable_id set default auth.uid();

create unique index if not exists vehiculos_dominio_unico
  on public.vehiculos (upper(dominio)) where dominio <> '';

-- ---------------------------------------------------------------------
-- Interesados (clientes que buscan un auto). Lo que buscan son campos
-- opcionales b_*: solo se filtra por los que esten cargados.
-- ---------------------------------------------------------------------
create table if not exists public.interesados (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null default '',
  telefono  text not null default '',
  email     text not null default '',
  origen    text not null default 'salon',
  estado    text not null default 'nuevo',
  proximo_contacto date,
  notas     text not null default '',
  b_tipo    text not null default '',
  b_marca   text not null default '',
  b_modelo  text not null default '',
  b_anio_desde int,
  b_anio_hasta int,
  b_km_max  int,
  b_precio_max numeric,
  b_moneda  text not null default 'ARS',
  b_color   text not null default '',
  b_combustible text not null default '',
  b_transmision text not null default '',
  b_otros   text not null default '',
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);

-- v2: el interesado puede querer COMPRAR (b_*: lo que busca) o VENDER /
-- dejar en consigna (v_*: el auto que ofrece, aunque todavia no este en el
-- playon). Tiene un vendedor responsable al que se le avisan las oportunidades.
alter table public.interesados add column if not exists tipo text not null default 'compra';
alter table public.interesados add column if not exists vendedor_id uuid references public.miembros(user_id) on delete set null;
alter table public.interesados add column if not exists vehiculo_id uuid references public.vehiculos(id) on delete set null;
alter table public.interesados add column if not exists v_tipo text not null default 'auto';
alter table public.interesados add column if not exists v_marca text not null default '';
alter table public.interesados add column if not exists v_modelo text not null default '';
alter table public.interesados add column if not exists v_version text not null default '';
alter table public.interesados add column if not exists v_anio int;
alter table public.interesados add column if not exists v_km int;
alter table public.interesados add column if not exists v_color text not null default '';
alter table public.interesados add column if not exists v_combustible text not null default '';
alter table public.interesados add column if not exists v_transmision text not null default '';
alter table public.interesados add column if not exists v_precio numeric;
alter table public.interesados add column if not exists v_moneda text not null default 'ARS';
alter table public.interesados alter column vendedor_id set default auth.uid();

do $$ begin
  alter table public.interesados add constraint interesados_tipo_ck check (tipo in ('compra','vende'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.interesados add constraint interesados_estado_ck
    check (estado in ('nuevo','contactado','seguimiento','compro','perdido'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Ventas y permutas
-- ---------------------------------------------------------------------
create table if not exists public.ventas (
  id            uuid primary key default gen_random_uuid(),
  vehiculo_id   uuid not null references public.vehiculos(id) on delete restrict,
  vendedor_id   uuid references public.miembros(user_id) on delete set null,
  interesado_id uuid references public.interesados(id) on delete set null,
  cliente_nombre   text not null default '',
  cliente_contacto text not null default '',
  fecha_venta   date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  fecha_entrega date,
  estado        text not null default 'en_proceso',
  notas         text not null default '',
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);
-- El dia de la venta es el de Argentina (el servidor esta en hora UTC: despues de las 21 ya seria "mañana")
alter table public.ventas alter column fecha_venta set default (now() at time zone 'America/Argentina/Buenos_Aires')::date;

do $$ begin
  alter table public.ventas add constraint ventas_estado_ck
    check (estado in ('en_proceso','lista','entregado','cancelado'));
exception when duplicate_object then null; end $$;

-- v17: el auto de esta venta volvio a entrar (el cliente lo entrego en permuta, lo vendio o lo dejo en consigna).
-- La venta queda en el historial y el auto vuelve a estar en stock.
alter table public.ventas add column if not exists auto_volvio boolean not null default false;

-- Un auto no puede estar en dos ventas activas a la vez
do $$ begin
  if coalesce((select indexdef from pg_indexes where schemaname = 'public' and indexname = 'ventas_un_auto_activo'), '') not like '%auto_volvio%' then
    drop index if exists public.ventas_un_auto_activo;
    create unique index ventas_un_auto_activo on public.ventas (vehiculo_id) where estado <> 'cancelado' and not auto_volvio;
  end if;
end $$;

create table if not exists public.permutas (
  id          uuid primary key default gen_random_uuid(),
  venta_id    uuid not null references public.ventas(id) on delete cascade,
  vehiculo_id uuid not null references public.vehiculos(id) on delete restrict,
  creado      timestamptz not null default now(),
  unique (venta_id, vehiculo_id)
);

-- ---------------------------------------------------------------------
-- Oportunidades: un comprador interesado que coincide con un auto en stock
-- (propio o consigna) o con alguien que quiere vender. Los cruces se calculan
-- en la web; aca se guarda solo lo que el vendedor hizo con cada uno.
-- clave = '<comprador>:v:<vehiculo>' o '<comprador>:o:<oferente>'
-- ---------------------------------------------------------------------
create table if not exists public.oportunidades (
  clave        text primary key,
  comprador_id uuid not null references public.interesados(id) on delete cascade,
  vehiculo_id  uuid references public.vehiculos(id) on delete cascade,
  oferente_id  uuid references public.interesados(id) on delete cascade,
  estado       text not null default 'nueva',
  notas        text not null default '',
  actualizado  timestamptz not null default now(),
  actualizado_por uuid default auth.uid()
);

do $$ begin
  alter table public.oportunidades add constraint oportunidades_estado_ck
    check (estado in ('nueva','contactado','negociando','concretada','descartada'));
exception when duplicate_object then null; end $$;

-- v9: control de los administradores. Cuando el CRM le muestra la oportunidad
-- al vendedor responsable queda "avisado" (con hora del servidor), y cuando
-- deja de estar "nueva" queda "contactado". Una vez puestas no cambian.
alter table public.oportunidades add column if not exists avisado timestamptz;
alter table public.oportunidades add column if not exists avisado_a uuid references auth.users(id) on delete set null;
alter table public.oportunidades add column if not exists contactado timestamptz;
-- v14: cada combinacion tiene su propia fecha para volver a contactar
alter table public.oportunidades add column if not exists proximo_contacto date;

create or replace function public.oportunidad_control() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.avisado := coalesce(old.avisado, case when new.avisado is not null then now() end);
    new.avisado_a := case when old.avisado is not null then old.avisado_a else coalesce(auth.uid(), new.avisado_a) end;
    new.contactado := coalesce(old.contactado, case when new.estado <> 'nueva' then now() end);
  else
    new.avisado := case when new.avisado is not null then now() end;
    if new.avisado is not null then new.avisado_a := coalesce(auth.uid(), new.avisado_a); end if;
    new.contactado := case when new.estado <> 'nueva' then now() end;
  end if;
  if new.avisado is null then new.avisado_a := null; end if;
  return new;
end $$;
drop trigger if exists control on public.oportunidades;
create trigger control before insert or update on public.oportunidades
  for each row execute function public.oportunidad_control();

-- ---------------------------------------------------------------------
-- v10: historial de contactos con cada interesado (fecha, por donde y en que
-- termino la charla). "descartado": el cliente no se muestra en Interesados
-- hasta que aparezca una coincidencia nueva con lo que busca u ofrece.
-- ---------------------------------------------------------------------
create table if not exists public.contactos (
  id            uuid primary key default gen_random_uuid(),
  interesado_id uuid not null references public.interesados(id) on delete cascade,
  fecha         date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  medio         text not null default 'whatsapp',
  sobre         text not null default '',
  nota          text not null default '',
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);
create index if not exists contactos_interesado on public.contactos (interesado_id, fecha desc);
do $$ begin
  alter table public.contactos add constraint contactos_medio_ck
    check (medio in ('whatsapp','llamada','visita','email','otro','descarte'));
exception when duplicate_object then null; end $$;
alter table public.interesados add column if not exists descartado timestamptz;

-- ---------------------------------------------------------------------
-- Documentacion (checklist por vehiculo) y archivos adjuntos
-- ---------------------------------------------------------------------
create table if not exists public.documentos (
  vehiculo_id   uuid not null references public.vehiculos(id) on delete cascade,
  item          text not null,
  estado        text not null default 'faltante',
  observaciones text not null default '',
  actualizado   timestamptz not null default now(),
  primary key (vehiculo_id, item)
);

do $$ begin
  alter table public.documentos add constraint documentos_estado_ck
    check (estado in ('faltante','pedido','en_proceso','listo','no_aplica'));
exception when duplicate_object then null; end $$;

create table if not exists public.archivos (
  id          uuid primary key default gen_random_uuid(),
  vehiculo_id uuid not null references public.vehiculos(id) on delete cascade,
  item        text not null default 'otros',
  nombre      text not null default '',
  path        text not null,
  tamano      bigint,
  tipo_mime   text not null default '',
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);

-- v5: huella (SHA-256) del contenido, para no subir dos veces el mismo archivo
alter table public.archivos add column if not exists huella text;

create table if not exists public.fotos (
  id          uuid primary key default gen_random_uuid(),
  vehiculo_id uuid not null references public.vehiculos(id) on delete cascade,
  path        text not null,
  orden       int not null default 0,
  creado      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Infracciones (general: dominio + cantidad por municipio, sin montos)
-- ---------------------------------------------------------------------
create table if not exists public.infracciones (
  id          uuid primary key default gen_random_uuid(),
  dominio     text not null default '',
  municipio   text not null default '',
  cantidad    int not null default 1,
  estado      text not null default 'impaga',
  responsable text not null default '',
  detalles    text not null default '',
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

do $$ begin
  alter table public.infracciones add constraint infracciones_estado_ck
    check (estado in ('impaga','en_gestion','pagada','anulada'));
exception when duplicate_object then null; end $$;

create table if not exists public.municipios (
  id     uuid primary key default gen_random_uuid(),
  nombre text not null default '',
  url    text not null default '',
  orden  int not null default 0
);

-- Paginas de consulta iniciales (solo si la lista esta vacia; se editan en Ajustes)
insert into public.municipios (nombre, url, orden)
select * from (values
  ('Nacional (ANSV)', 'https://consultainfracciones.seguridadvial.gob.ar/', 1),
  ('Provincia de Buenos Aires', 'https://infraccionesba.gba.gob.ar/consulta-infraccion', 2),
  ('Ciudad de Buenos Aires', 'https://buenosaires.gob.ar/consulta-de-infracciones', 3)
) v(nombre, url, orden)
where not exists (select 1 from public.municipios);

-- ---------------------------------------------------------------------
-- Configuracion general (nombre, WhatsApp, etc. del catalogo)
-- ---------------------------------------------------------------------
create table if not exists public.config (
  clave text primary key,
  valor text not null default ''
);

insert into public.config (clave, valor) values
  ('nombre', 'Engel Automotores'),
  ('whatsapp', ''),
  ('direccion', ''),
  ('instagram', ''),
  ('texto_catalogo', 'Estos son los vehículos que tenemos disponibles. Escribinos por WhatsApp por cualquier consulta.')
on conflict (clave) do nothing;
-- Desde cuando se controla si los vendedores ven las oportunidades a tiempo (v9)
insert into public.config (clave, valor)
values ('control_oportunidades_desde', to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD'))
on conflict (clave) do nothing;

-- ---------------------------------------------------------------------
-- Historial de cambios
-- ---------------------------------------------------------------------
create table if not exists public.auditoria (
  id          bigserial primary key,
  fecha       timestamptz not null default now(),
  usuario     uuid,
  tabla       text not null,
  registro    text not null default '',
  accion      text not null,
  cambios     jsonb
);
create index if not exists auditoria_fecha on public.auditoria (fecha desc);

create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  viejo jsonb; nuevo jsonb; dif jsonb := '{}'::jsonb; k text; reg text;
begin
  if tg_op = 'DELETE' then
    viejo := to_jsonb(old);
    reg := coalesce(viejo->>'id', viejo->>'clave', viejo->>'vehiculo_id', viejo->>'user_id', '');
    insert into auditoria (usuario, tabla, registro, accion, cambios)
    values (auth.uid(), tg_table_name, reg, 'borrar', viejo);
    return old;
  end if;
  nuevo := to_jsonb(new);
  reg := coalesce(nuevo->>'id', nuevo->>'clave', nuevo->>'vehiculo_id', nuevo->>'user_id', '');
  if tg_table_name = 'documentos' then reg := reg || ':' || (nuevo->>'item'); end if;
  if tg_op = 'INSERT' then
    insert into auditoria (usuario, tabla, registro, accion, cambios)
    values (auth.uid(), tg_table_name, reg, 'crear', nuevo);
    return new;
  end if;
  viejo := to_jsonb(old);
  for k in select jsonb_object_keys(nuevo) loop
    if k not in ('actualizado') and (viejo->k) is distinct from (nuevo->k) then
      dif := dif || jsonb_build_object(k, jsonb_build_object('antes', viejo->k, 'despues', nuevo->k));
    end if;
  end loop;
  if dif <> '{}'::jsonb then
    insert into auditoria (usuario, tabla, registro, accion, cambios)
    values (auth.uid(), tg_table_name, reg, 'modificar', dif);
  end if;
  return new;
end $$;

create or replace function public.tocar_actualizado() returns trigger
language plpgsql as $$
begin new.actualizado := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['vehiculos','interesados','ventas','documentos','infracciones','oportunidades','proveedores','contactos'] loop
    execute format('drop trigger if exists tocar on public.%I', t);
    execute format('create trigger tocar before update on public.%I for each row execute function public.tocar_actualizado()', t);
  end loop;
  foreach t in array array['miembros','vehiculos','interesados','ventas','permutas','documentos','archivos','fotos','infracciones','municipios','config','oportunidades','proveedores','contactos'] loop
    execute format('drop trigger if exists auditar on public.%I', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function public.auditar()', t);
  end loop;
end $$;

-- v13: "quien lo hizo" lo pone siempre la base (la sesion que guarda), y despues
-- no se cambia. Asi la actividad de cada persona (Equipo, historial) no se puede
-- atribuir a otro.
create or replace function public.fijar_autor() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.creado_por := auth.uid(); end if;
  else
    new.creado_por := old.creado_por;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  for t in select c.table_name from information_schema.columns c
           join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
           where c.table_schema = 'public' and c.column_name = 'creado_por' loop
    execute format('drop trigger if exists autor on public.%I', t);
    execute format('create trigger autor before insert or update on public.%I for each row execute function public.fijar_autor()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Seguridad (RLS): solo miembros activos ven y cargan datos.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['miembros','vehiculos','interesados','ventas','permutas','documentos','archivos','fotos','infracciones','municipios','config','auditoria','oportunidades','proveedores','contactos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  foreach t in array array['vehiculos','interesados','ventas','permutas','documentos','archivos','fotos','infracciones','municipios','oportunidades','proveedores','contactos'] loop
    execute format('drop policy if exists equipo on public.%I', t);
    execute format('create policy equipo on public.%I for all to authenticated using ((select public.es_miembro())) with check ((select public.es_miembro()))', t);
  end loop;
end $$;
revoke all on all tables in schema public from anon; -- tampoco alguna tabla vieja que haya quedado
grant usage on all sequences in schema public to authenticated;

drop policy if exists ver on public.miembros;
create policy ver on public.miembros for select to authenticated
  using ((select public.es_miembro()) or user_id = auth.uid());
drop policy if exists admin on public.miembros;
create policy admin on public.miembros for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

drop policy if exists ver on public.config;
create policy ver on public.config for select to authenticated using ((select public.es_miembro()));
drop policy if exists admin on public.config;
create policy admin on public.config for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

drop policy if exists ver on public.auditoria;
create policy ver on public.auditoria for select to authenticated using ((select public.es_miembro()));

-- Un usuario ACTIVO queda confirmado en Supabase Auth, aunque este prendido
-- "Confirm email" (asi el administrador no depende de mails de confirmacion).
create or replace function public.confirmar_si_activo() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if new.activo then
    update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now())
    where id = new.user_id and email_confirmed_at is null;
  end if;
  return new;
end $$;
drop trigger if exists confirmar_si_activo on public.miembros;
create trigger confirmar_si_activo after insert or update of activo on public.miembros
  for each row execute function public.confirmar_si_activo();
-- Los que ya estaban activos y quedaron sin confirmar
update auth.users set email_confirmed_at = now()
where email_confirmed_at is null and id in (select user_id from public.miembros where activo);

-- v12: equipo. Un administrador elige, para cada usuario, de quienes ve la
-- actividad (puede ser mas de una persona). Solo un admin puede cambiarlo:
-- la tabla miembros solo la escriben los administradores.
alter table public.miembros add column if not exists sigue uuid[] not null default '{}';
do $$ begin
  alter table public.miembros add constraint miembros_no_se_sigue check (not (user_id = any(sigue)));
exception when duplicate_object then null; end $$;
-- (v11 guardaba un solo "supervisor" por persona: se pasa a la lista nueva)
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'miembros' and column_name = 'supervisor_id') then
    update public.miembros s set sigue = array(select distinct x from unnest(s.sigue || array(
      select m.user_id from public.miembros m where m.supervisor_id = s.user_id)) x)
    where exists (select 1 from public.miembros m where m.supervisor_id = s.user_id);
    alter table public.miembros drop column supervisor_id;
  end if;
end $$;

-- Un administrador no se puede quitar a si mismo el rol ni desactivarse
create or replace function public.proteger_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.user_id = auth.uid() and (new.rol <> 'admin' or not new.activo) and old.rol = 'admin' then
    raise exception 'No podes quitarte el rol de administrador ni desactivarte a vos mismo';
  end if;
  return new;
end $$;
drop trigger if exists proteger_admin on public.miembros;
create trigger proteger_admin before update on public.miembros
  for each row execute function public.proteger_admin();

-- Un administrador le pone una contraseña nueva a un usuario (para cuando
-- alguien se la olvida y no le llega el mail). La contraseña no queda en el historial.
create or replace function public.admin_cambiar_clave(p_usuario uuid, p_clave text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar contraseñas';
  end if;
  if length(coalesce(p_clave, '')) < 10 then
    raise exception 'La contraseña tiene que tener al menos 10 caracteres';
  end if;
  update auth.users set encrypted_password = crypt(p_clave, gen_salt('bf')), updated_at = now(),
         email_confirmed_at = coalesce(email_confirmed_at, now())
  where id = p_usuario;
  if not found then
    raise exception 'Usuario no encontrado';
  end if;
  -- Con la contraseña nueva, las sesiones abiertas de esa persona se cierran
  if p_usuario <> auth.uid() then perform public.borrar_sesiones(p_usuario); end if;
end $$;
revoke all on function public.admin_cambiar_clave(uuid, text) from public, anon;
grant execute on function public.admin_cambiar_clave(uuid, text) to authenticated;

-- Un administrador habilita que se cree el usuario de ese email (lo usa el CRM al tocar "+ Nuevo usuario")
create or replace function public.permitir_alta(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede crear usuarios';
  end if;
  delete from public.altas where vence < now();
  insert into public.altas (email, vence) values (lower(trim(p_email)), now() + interval '10 minutes')
  on conflict (email) do update set vence = excluded.vence;
end $$;
revoke all on function public.permitir_alta(text) from public, anon;
grant execute on function public.permitir_alta(text) to authenticated;

-- ---------------------------------------------------------------------
-- Seguridad de acceso: registro de ingresos y sesiones abiertas.
-- (El ingreso es solo con contraseña: sin codigos ni apps en el celular.)
-- ---------------------------------------------------------------------
delete from public.config where clave = 'exigir_2fa';
-- Si alguien llego a activar un codigo de celular, se borra: el ingreso es solo con contraseña
delete from auth.mfa_factors;
drop function if exists public.admin_quitar_2fa(uuid);

-- Cada ingreso al CRM: quien, cuando, desde que IP y con que dispositivo.
-- Nadie lo puede borrar ni cambiar desde la web (solo se agrega).
create table if not exists public.ingresos (
  id       bigint generated always as identity primary key,
  user_id  uuid not null,
  fecha    timestamptz not null default now(),
  ip       text not null default '',
  agente   text not null default ''
);
alter table public.ingresos drop column if exists con_2fa;
create index if not exists ingresos_fecha on public.ingresos (fecha desc);
alter table public.ingresos enable row level security;
revoke all on public.ingresos from anon, authenticated;
grant select on public.ingresos to authenticated;
drop policy if exists ver on public.ingresos;
create policy ver on public.ingresos for select to authenticated
  using ((select public.es_admin()) or (user_id = auth.uid() and (select public.es_miembro())));

-- IP y navegador del pedido (los pone Supabase; cf-connecting-ip no lo puede inventar el navegador)
create or replace function public.datos_pedido() returns jsonb
language plpgsql stable set search_path = public as $$
declare h jsonb;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  h := coalesce(h, '{}'::jsonb);
  return jsonb_build_object(
    'ip', coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(h->>'x-real-ip', ''), split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)),
    'agente', left(coalesce(h->>'user-agent', ''), 300));
end $$;

create or replace function public.registrar_ingreso() returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb := public.datos_pedido();
begin
  if not public.es_miembro() then return; end if;
  -- El mismo ingreso no se anota dos veces seguidas (recargas de la pagina)
  if exists (select 1 from ingresos where user_id = auth.uid() and ip = d->>'ip' and agente = d->>'agente'
             and fecha > now() - interval '30 minutes') then return; end if;
  insert into ingresos (user_id, ip, agente)
  values (auth.uid(), coalesce(d->>'ip', ''), coalesce(d->>'agente', ''));
end $$;

-- Cierra todas las sesiones de una persona (en todos sus dispositivos)
create or replace function public.borrar_sesiones(p_usuario uuid) returns int
language plpgsql security definer set search_path = public, auth as $$
declare n int := 0;
begin
  delete from auth.sessions where user_id = p_usuario;
  get diagnostics n = row_count;
  begin delete from auth.refresh_tokens where user_id = p_usuario::text; exception when others then null; end;
  return n;
end $$;
revoke all on function public.borrar_sesiones(uuid) from public, anon, authenticated;

create or replace function public.cerrar_sesiones(p_usuario uuid) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_usuario is distinct from auth.uid() and not public.es_admin() then
    raise exception 'Solo un administrador puede cerrar las sesiones de otra persona';
  end if;
  return public.borrar_sesiones(p_usuario);
end $$;

-- Panorama de seguridad: sesiones abiertas e
-- ingresos. El administrador ve a todos; cada uno, solo lo suyo.
create or replace function public.seguridad() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  todos boolean := public.es_admin();
  res jsonb;
  logins jsonb := '[]'::jsonb;
begin
  if not public.es_miembro() then raise exception 'Sin permiso'; end if;
  select jsonb_build_object(
    'usuarios', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', u.id, 'email', u.email, 'ultimo_ingreso', u.last_sign_in_at,
        -- Solo datos para mostrar (la tabla tiene claves internas de los tokens que no salen de la base)
        'sesiones', coalesce((select jsonb_agg(jsonb_build_object(
                                'id', j->'id', 'created_at', j->'created_at', 'updated_at', j->'updated_at',
                                'refreshed_at', j->'refreshed_at', 'ip', j->'ip', 'user_agent', j->'user_agent')
                              order by j->>'created_at' desc)
                              from (select to_jsonb(se) j from auth.sessions se where se.user_id = u.id) x), '[]'::jsonb)))
      from auth.users u where todos or u.id = auth.uid()), '[]'::jsonb),
    'ingresos', coalesce((select jsonb_agg(to_jsonb(i) order by i.fecha desc) from (
        select * from ingresos where todos or user_id = auth.uid() order by fecha desc limit 500) i), '[]'::jsonb),
    'sesion_actual', auth.jwt()->>'session_id')
  into res;
  -- Historial de ingresos que guarda Supabase (incluye los de antes de este registro)
  if to_regclass('auth.audit_log_entries') is not null then
    begin
      execute $q$ select coalesce(jsonb_agg(jsonb_build_object('user_id', payload->>'actor_id', 'fecha', created_at,
                    'ip', ip_address, 'accion', payload->>'action') order by created_at desc), '[]'::jsonb)
                  from (select * from auth.audit_log_entries
                        where created_at > now() - interval '120 days'
                          and payload->>'action' in ('login', 'user_signedup', 'user_recovery_requested', 'user_updated_password')
                          and ($1 or payload->>'actor_id' = auth.uid()::text)
                        order by created_at desc limit 1000) a $q$
        into logins using todos;
    exception when others then logins := '[]'::jsonb;
    end;
  end if;
  return res || jsonb_build_object('logins', logins);
end $$;

-- Al desactivar a alguien (o sacarle el rol de administrador) se le cierran las sesiones
create or replace function public.cerrar_si_cambia_acceso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (old.activo and not new.activo) or (old.rol = 'admin' and new.rol <> 'admin') then
    perform public.borrar_sesiones(new.user_id);
  end if;
  return new;
end $$;
drop trigger if exists cerrar_si_cambia_acceso on public.miembros;
create trigger cerrar_si_cambia_acceso after update of activo, rol on public.miembros
  for each row execute function public.cerrar_si_cambia_acceso();

revoke all on function public.registrar_ingreso() from public, anon;
revoke all on function public.cerrar_sesiones(uuid) from public, anon;
revoke all on function public.seguridad() from public, anon;
revoke all on function public.datos_pedido() from public, anon, authenticated;
grant execute on function public.registrar_ingreso() to authenticated;
grant execute on function public.cerrar_sesiones(uuid) to authenticated;
grant execute on function public.seguridad() to authenticated;

-- Funciones internas: nadie las llama desde afuera
revoke all on function public.sesion_valida() from public, anon;
grant execute on function public.sesion_valida() to authenticated;
revoke all on function public.es_miembro() from public, anon;
revoke all on function public.es_admin() from public, anon;

-- ---------------------------------------------------------------------
-- Archivos (Storage): "documentos" privado, "fotos" publico (catalogo)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true)
  on conflict (id) do update set public = true;
update storage.buckets set file_size_limit = 15728640,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id = 'fotos';
update storage.buckets set file_size_limit = 31457280,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']
  where id = 'documentos';

drop policy if exists engel_documentos on storage.objects;
create policy engel_documentos on storage.objects for all to authenticated
  using (bucket_id = 'documentos' and (select public.es_miembro()))
  with check (bucket_id = 'documentos' and (select public.es_miembro()));

drop policy if exists engel_fotos on storage.objects;
create policy engel_fotos on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and (select public.es_miembro()))
  with check (bucket_id = 'fotos' and (select public.es_miembro()));

-- El dominio (la patente) no se muestra nunca en el catalogo: el campo no se manda y, ademas, se borra
-- de los textos si alguien lo escribio ahi. Mismas reglas que web/js/patentes.js (cambiarlas en los dos).
create or replace function public.ocultar_patente(p_texto text, p_dominio text default '', p_libre boolean default true) returns text
language plpgsql immutable set search_path = public as $$
declare
  no_es constant text := 'ADV|AIR|AKT|ALP|AMG|ASX|AYA|BIZ|BMW|BOB|BOX|BOY|BRZ|BYD|CBR|CLA|CLK|CLS|CRF|CTS|DAY|DBX|DLX|DUE|DXR|ECO|EQA|EQB|EQC|EQE|EQS|EXC|FAT|FIT|FOX|FUN|GAC|GL'
    || 'A|GLB|GLC|GLE|GLH|GLK|GLS|GMX|GOL|GSX|GTL|GTS|GTX|GWM|GXL|HAN|HOT|IKA|JAC|JET|JMC|JOY|KIA|KLR|KLX|KTM|KYC|LBX|LOW|MAX|NEW|ONE|ORA|PAN|PCX|PIK|PRO|QIN|'
    || 'RAM|RAY|RCZ|RIO|SED|SLC|SLK|SMX|SRK|SRT|SRV|SRX|SWM|SXR|SYM|TNT|TRK|TVS|TXL|TXR|UNI|UNO|WAY|WRX|XRE|XTZ|YBR|ZIP|ZOE|CVT|GNC|TDI|TSI|MSI|AUT|MAN|XEI|XL'
    || 'I|SEG|GLX|GTI|LTZ|ABS|HDI|CDI|TFS|XLS|XLT|RAV|TOP|SEL|VTI|EXL|LTD|DCI|JTD|MPI|GSE|TCE|THP|HSE|CRD|TDV|GTC|SXT|STX|SVT|HEV|DSG|CAT|CAB|USD|ARS|KMS|CON|'
    || 'SIN|POR|SON|LOS|LAS|UNA|MAS|DEL|QUE|HAY|SUV|MOD';
  s constant text := '[^[:alnum:]]{0,3}';
  antes constant text := '(?<![[:alnum:]])';
  fin constant text := '(?![[:alnum:]])(?![.,][0-9])';
  nombre constant text := '(?:patente|dominio|chapa|matr[ií]cula)' || s || '(?:n[°ºro.]{0,3}' || s || ')?';
  propia text := regexp_replace(coalesce(p_dominio, ''), '[^A-Za-z0-9]', '', 'g');
  t text := p_texto;
begin
  if coalesce(t, '') = '' then return t; end if;
  -- La del auto, escrita de cualquier forma (AB123CD, ab 123 cd, AB-123-CD)
  if length(propia) >= 5 then
    t := regexp_replace(t, '(?:' || nombre || ')?' || array_to_string(regexp_split_to_array(propia, ''), s), ' ', 'gi');
  end if;
  -- Con la palabra adelante: "patente ABC 123"
  t := regexp_replace(t, antes || nombre || '(?:[a-z]{2}' || s || '[0-9]{3}' || s || '[a-z]{2}|[a-z]{3}' || s || '[0-9]{3}|[0-9]{3}' || s
    || '[a-z]{3}|[a-z]' || s || '[0-9]{3}' || s || '[a-z]{3})' || fin, ' ', 'gi');
  if p_libre then
    -- Suelta y todo junto (no "GLA200" ni "150CVT")
    t := regexp_replace(t, antes || '(?:a[a-z][0-9]{3}[a-z]{2}|a[0-9]{3}(?!' || no_es || ')[a-z]{3}|(?!' || no_es || ')[a-z]{3}[0-9]{3}|[0-9]{3}(?!'
      || no_es || ')[a-z]{3})' || fin, ' ', 'gi');
    -- Suelta y separada, en mayusculas (no "GLA 200" ni "AT 150 CV")
    t := regexp_replace(t, antes || 'A[A-Z][ .-]{0,2}[0-9]{3}[ .-]{0,2}(?!CV|HP|KM|NM|CC|MM|DE)[A-Z]{2}' || fin, ' ', 'g');
    t := regexp_replace(t, antes || '(?!' || no_es || ')[A-Z]{3}[ .-]{1,2}[0-9]{3}' || fin || '(?! ?(?:CV|HP|KM|NM|CC|MM|MIL|%))', ' ', 'g');
  end if;
  if t = p_texto then return p_texto; end if;
  t := regexp_replace(regexp_replace(regexp_replace(t, '\([ ]*\)', ' ', 'g'), ' +([.,;)])', '\1', 'g'), ' {2,}', ' ', 'g');
  return regexp_replace(t, '^[ ,;:|/-]+|[ ,;:|/-]+$', '', 'g');
end $$;
revoke all on function public.ocultar_patente(text, text, boolean) from public, anon;
grant execute on function public.ocultar_patente(text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Catalogo publico: lo UNICO que puede leer alguien sin usuario.
-- Devuelve solo datos de publicacion (nunca titular, papeles, multas).
-- ---------------------------------------------------------------------
create or replace function public.catalogo_publico() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'creado' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', v.id, 'tipo', v.tipo, 'marca', ocultar_patente(v.marca, v.dominio, false), 'modelo', ocultar_patente(v.modelo, v.dominio, false),
      'version', ocultar_patente(v.version, v.dominio),
      'anio', v.anio, 'km', v.km, 'color', ocultar_patente(v.color, v.dominio, false), 'combustible', ocultar_patente(v.combustible, v.dominio, false),
      'transmision', ocultar_patente(v.transmision, v.dominio, false),
      'precio', case when v.precio_consultar then null else v.precio end,
      'moneda', v.moneda, 'descripcion', ocultar_patente(v.descripcion, v.dominio), 'creado', v.creado,
      'fotos', coalesce((select jsonb_agg(f.path order by f.orden, f.creado)
                         from fotos f where f.vehiculo_id = v.id), '[]'::jsonb)
    ) x
    from vehiculos v
    where v.publicado and not v.archivado
      and v.tenencia is distinct from 'proveedor' -- los autos de proveedores no son nuestros
      and not exists (select 1 from ventas s where s.vehiculo_id = v.id and s.estado <> 'cancelado' and not s.auto_volvio)
  ) q;
$$;

create or replace function public.catalogo_config() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(clave, valor), '{}'::jsonb) from config
  where clave in ('nombre','whatsapp','direccion','instagram','texto_catalogo');
$$;

-- ---------------------------------------------------------------------
-- Version del esquema (la web avisa si la base quedo atras)
-- ---------------------------------------------------------------------
-- v8: los autos de proveedores tienen un solo precio, el que publican ellos.
-- Se corre una sola vez (antes de subir la version a 8).
do $$
begin
  if to_regprocedure('public.version_esquema()') is not null then
    execute $q$
      update public.vehiculos set precio = precio_proveedor
      where tenencia = 'proveedor' and precio_proveedor is not null
        and precio is distinct from precio_proveedor and public.version_esquema() < 8
    $q$;
  end if;
end $$;

create or replace function public.version_esquema() returns int
language sql immutable as $$ select 17 $$;

revoke all on function public.catalogo_publico() from public;
revoke all on function public.catalogo_config() from public;
grant execute on function public.catalogo_publico() to anon, authenticated;
grant execute on function public.catalogo_config() to anon, authenticated;
grant execute on function public.version_esquema() to anon, authenticated;
grant execute on function public.es_miembro() to authenticated;
grant execute on function public.es_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Tiempo real: la pantalla se actualiza sola con los cambios de los demas
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['miembros','vehiculos','interesados','ventas','permutas','documentos','archivos','fotos','infracciones','municipios','config','oportunidades','proveedores','contactos'] loop
      if not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
