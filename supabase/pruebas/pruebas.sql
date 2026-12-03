-- Pruebas de la base: reglas de acceso, catalogo publico y historial.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@engel.com'),
  ('00000000-0000-0000-0000-00000000000b', 'vendedor@engel.com'),
  ('00000000-0000-0000-0000-00000000000c', 'extrano@otro.com');

do $$ begin
  assert (select rol from miembros where email = 'admin@engel.com') = 'admin', 'el primer usuario debe ser admin';
  assert (select activo from miembros where email = 'admin@engel.com'), 'el primer usuario debe estar activo';
  assert not (select activo from miembros where email = 'vendedor@engel.com'), 'los siguientes quedan inactivos';
end $$;

-- El admin activa al vendedor
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update miembros set activo = true, nombre = 'Juan' where email = 'vendedor@engel.com';
do $$ begin
  assert (select activo from miembros where email = 'vendedor@engel.com'), 'el admin puede activar usuarios';
end $$;
reset role;
do $$ begin
  assert (select email_confirmed_at from auth.users where email = 'vendedor@engel.com') is not null, 'al activarlo queda confirmado';
  assert (select email_confirmed_at from auth.users where email = 'admin@engel.com') is not null, 'el primer usuario queda confirmado';
  assert (select email_confirmed_at from auth.users where email = 'extrano@otro.com') is null, 'un inactivo no se confirma';
end $$;
set local role authenticated;

-- El admin no se puede sacar el rol a si mismo
do $$ begin
  begin
    update miembros set rol = 'vendedor' where email = 'admin@engel.com';
    raise exception 'debio fallar';
  exception when others then
    assert sqlerrm like 'No podes%', 'mensaje inesperado: ' || sqlerrm;
  end;
end $$;

-- El admin le pone una contraseña nueva al vendedor
select admin_cambiar_clave('00000000-0000-0000-0000-00000000000b', 'nueva123');
reset role;
do $$ begin
  assert (select encrypted_password = extensions.crypt('nueva123', encrypted_password) from auth.users
          where id = '00000000-0000-0000-0000-00000000000b'), 'la contraseña nueva funciona';
end $$;
set local role authenticated;
do $$ begin
  begin
    perform admin_cambiar_clave('00000000-0000-0000-0000-00000000000b', '123');
    raise exception 'debio fallar';
  exception when others then assert sqlerrm like '%al menos 6%', sqlerrm; end;
end $$;

-- El vendedor carga autos, papeles, interesados y una venta
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
insert into vehiculos (id, dominio, marca, modelo, anio, titular, publicado, precio, moneda)
values ('10000000-0000-0000-0000-000000000001', 'AB123CD', 'Toyota', 'Corolla', 2019, 'Perez SECRETO', true, 18000, 'USD'),
       ('10000000-0000-0000-0000-000000000002', 'ABC123', 'Ford', 'Ka', 2015, '', true, 9000000, 'ARS'),
       ('10000000-0000-0000-0000-000000000003', 'AA111AA', 'Fiat', 'Cronos', 2022, '', false, null, 'ARS');
insert into documentos (vehiculo_id, item, estado) values ('10000000-0000-0000-0000-000000000001', 'titulo', 'listo');
insert into fotos (vehiculo_id, path, orden) values ('10000000-0000-0000-0000-000000000001', 'x/1.jpg', 0);
insert into interesados (nombre, b_marca) values ('Cliente', 'toyota');
-- v2: alguien que quiere vender y una oportunidad comprador <-> vendedor
insert into interesados (id, nombre, tipo, v_marca, v_modelo, v_anio) values
  ('30000000-0000-0000-0000-000000000001', 'Quiere vender', 'vende', 'Toyota', 'Etios', 2018);
insert into interesados (id, nombre, b_marca) values ('30000000-0000-0000-0000-000000000002', 'Comprador', 'toyota');
insert into oportunidades (clave, comprador_id, oferente_id, estado)
values ('30000000-0000-0000-0000-000000000002:o:30000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'contactado');
do $$ begin
  assert (select vendedor_id from interesados where nombre = 'Comprador') = '00000000-0000-0000-0000-00000000000b',
    'el responsable por defecto es quien lo carga';
  assert (select tipo from interesados where nombre = 'Cliente') = 'compra', 'por defecto quiere comprar';
  begin
    insert into interesados (nombre, tipo) values ('x', 'otro');
    raise exception 'debio fallar';
  exception when check_violation then null;
  end;
  begin
    update oportunidades set estado = 'inventado';
    raise exception 'debio fallar';
  exception when check_violation then null;
  end;
end $$;
-- Si se borra el comprador, se borran sus oportunidades
delete from interesados where id = '30000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from oportunidades) = 0, 'oportunidades borradas en cascada';
end $$;
do $$ begin
  assert (select count(*) from vehiculos) = 3, 'el vendedor ve los autos';
  assert (select creado_por from vehiculos where dominio = 'AB123CD') = '00000000-0000-0000-0000-00000000000b';
end $$;

-- Un vendedor NO puede cambiar contraseñas de otros
do $$ begin
  begin
    perform admin_cambiar_clave('00000000-0000-0000-0000-00000000000a', 'hackeo123');
    raise exception 'debio fallar';
  exception when others then assert sqlerrm like 'Solo un administrador%', sqlerrm; end;
end $$;

-- Dominio repetido (sin importar mayusculas) se rechaza
do $$ begin
  begin
    insert into vehiculos (dominio) values ('ab123cd');
    raise exception 'debio fallar';
  exception when unique_violation then null;
  end;
end $$;

-- El vendedor no puede tocar usuarios ni la configuracion
update miembros set rol = 'admin' where email = 'vendedor@engel.com';
update config set valor = 'hackeado' where clave = 'nombre';
do $$ begin
  assert (select rol from miembros where email = 'vendedor@engel.com') = 'vendedor', 'vendedor no puede hacerse admin';
  assert (select valor from config where clave = 'nombre') <> 'hackeado', 'vendedor no cambia config';
end $$;

-- Catalogo: solo publicados, sin datos internos
do $$ declare c jsonb; begin
  c := catalogo_publico();
  assert jsonb_array_length(c) = 2, 'deben verse 2 autos publicados, se ven ' || jsonb_array_length(c);
  assert c::text not like '%SECRETO%', 'el catalogo no debe mostrar el titular';
  assert c::text not like '%AB123CD%', 'el catalogo no debe mostrar el dominio';
end $$;

-- Al venderlo desaparece del catalogo; si se cancela la venta, vuelve
insert into ventas (id, vehiculo_id, cliente_nombre) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Comprador');
do $$ begin
  assert jsonb_array_length(catalogo_publico()) = 1, 'el auto vendido no debe aparecer';
end $$;
do $$ begin
  begin
    insert into ventas (vehiculo_id) values ('10000000-0000-0000-0000-000000000001');
    raise exception 'debio fallar';
  exception when unique_violation then null;
  end;
end $$;
update ventas set estado = 'cancelado' where id = '20000000-0000-0000-0000-000000000001';
do $$ begin
  assert jsonb_array_length(catalogo_publico()) = 2, 'venta cancelada: vuelve al catalogo';
end $$;

-- Permuta: el auto recibido queda en stock aunque se borre la venta
insert into permutas (venta_id, vehiculo_id) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003');
delete from ventas where id = '20000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from permutas) = 0;
  assert (select count(*) from vehiculos where dominio = 'AA111AA') = 1, 'el auto de la permuta sigue en stock';
end $$;

-- Historial
do $$ begin
  assert (select count(*) from auditoria where tabla = 'vehiculos' and accion = 'crear') = 3, 'historial de altas';
  assert exists (select 1 from auditoria where tabla = 'ventas' and accion = 'modificar' and cambios ? 'estado'), 'historial de cambios';
  assert exists (select 1 from auditoria where tabla = 'ventas' and accion = 'borrar'), 'historial de bajas';
end $$;

-- Un usuario inactivo no ve nada
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  assert (select count(*) from vehiculos) = 0, 'inactivo no ve autos';
  assert (select count(*) from interesados) = 0, 'inactivo no ve interesados';
  assert (select count(*) from auditoria) = 0, 'inactivo no ve historial';
  assert (select count(*) from oportunidades) = 0, 'inactivo no ve oportunidades';
end $$;

-- Sin usuario (anon): solo el catalogo
set local role anon;
set local request.jwt.claim.sub = '';
do $$ begin
  begin
    perform count(*) from vehiculos;
    raise exception 'debio fallar';
  exception when insufficient_privilege then null;
  end;
  assert jsonb_array_length(catalogo_publico()) = 2, 'anon ve el catalogo';
  assert catalogo_config()->>'nombre' is not null, 'anon ve el nombre de la concesionaria';
  assert version_esquema() = 5;
end $$;

-- Tarea diaria (salud.yml, conexion directa como dueño de la base): fecha de entrega pasada -> entregado; la de hoy sigue igual
reset role;
set local request.jwt.claim.sub = '';
insert into ventas (id, vehiculo_id, estado, fecha_entrega) values ('20000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001', 'lista', current_date - 2);
with c as (update public.ventas set estado = 'entregado' where estado in ('en_proceso', 'lista') and fecha_entrega < (now() at time zone 'America/Argentina/Buenos_Aires')::date returning 1) select count(*) from c;
do $$ begin
  assert (select estado from ventas where id = '20000000-0000-0000-0000-000000000009') = 'entregado', 'entrega vencida pasa a entregado';
end $$;
update ventas set estado = 'lista', fecha_entrega = (now() at time zone 'America/Argentina/Buenos_Aires')::date where id = '20000000-0000-0000-0000-000000000009';
with c as (update public.ventas set estado = 'entregado' where estado in ('en_proceso', 'lista') and fecha_entrega < (now() at time zone 'America/Argentina/Buenos_Aires')::date returning 1) select count(*) from c;
do $$ begin
  assert (select estado from ventas where id = '20000000-0000-0000-0000-000000000009') = 'lista', 'la entrega de hoy no se toca';
end $$;

rollback;
\echo 'PRUEBAS SQL OK'
