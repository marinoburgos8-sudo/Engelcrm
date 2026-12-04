-- Control despues de cada actualizacion (corre en la base real, NO cambia nada: todo se deshace al final).
-- Comprueba que las reglas de seguridad funcionen con las tablas reales de Supabase.
-- Solo imprime cantidades: nada de emails, IPs ni datos de clientes (los registros de GitHub pueden ser publicos).
\set ON_ERROR_STOP 1
begin;
select 'sesiones abiertas: ' || count(*) from auth.sessions;
select 'usuarios con verificacion en dos pasos: ' || count(distinct user_id) from auth.mfa_factors where status = 'verified';
select 'columnas de sesiones: ' || coalesce(string_agg(k, ', ' order by k), '(ninguna sesion)') from jsonb_object_keys(coalesce((select to_jsonb(s) from auth.sessions s limit 1), '{}'::jsonb)) k;
set local role authenticated;
-- Alguien que no existe: no ve nada, y las funciones no fallan
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000ff","aal":"aal1"}';
do $$ begin
  assert not public.sesion_valida() or not public.es_miembro(), 'un desconocido no puede ser miembro';
  assert (select count(*) from public.vehiculos) = 0, 'un desconocido no ve vehiculos';
  assert (select count(*) from public.interesados) = 0, 'un desconocido no ve interesados';
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000ff","session_id":"00000000-0000-4000-8000-0000000000ee","aal":"aal2"}';
do $$ begin
  assert not public.sesion_valida(), 'una sesion inexistente no es valida';
  assert (select count(*) from public.ventas) = 0, 'una sesion inexistente no ve ventas';
end $$;
reset role;
-- Un miembro activo real, con una sesion inventada: no ve nada (asi se comprueba con datos reales)
do $$
declare u uuid := (select user_id from public.miembros where activo limit 1);
begin
  if u is null then return; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'session_id', gen_random_uuid(), 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.vehiculos) = 0, 'miembro con sesion cerrada no ve vehiculos';
  execute 'reset role';
end $$;
-- seguridad() corre de punta a punta con la sesion real mas reciente de un administrador (sin mostrar nada)
do $$
declare s record; r jsonb;
begin
  select se.id, se.user_id into s from auth.sessions se join public.miembros m on m.user_id = se.user_id and m.activo and m.rol = 'admin'
  order by se.created_at desc limit 1;
  if s.id is null then raise notice 'sin sesiones de administrador para probar seguridad()'; return; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', s.user_id, 'session_id', s.id, 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  r := public.seguridad();
  execute 'reset role';
  assert r::text not like '%hmac%' and r::text not like '%refresh_token%', 'seguridad() no puede mostrar claves internas de las sesiones';
  raise notice 'seguridad(): % usuarios, % ingresos, % registros de Supabase', jsonb_array_length(r->'usuarios'), jsonb_array_length(r->'ingresos'), jsonb_array_length(r->'logins');
end $$;
rollback;
\echo 'CONTROL DE SEGURIDAD OK'
