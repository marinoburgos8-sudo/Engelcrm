-- Pruebas de la base: reglas de acceso, catalogo publico y historial.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'admin@engel.com');

-- v17: nadie se registra solo. Un administrador habilita el email y recien ahi se puede crear el usuario, una sola vez
do $$ begin
  begin
    insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000b', 'vendedor@engel.com');
    raise exception 'debio fallar';
  exception when others then assert sqlerrm like 'Registro cerrado%', sqlerrm; end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select permitir_alta(' Vendedor@Engel.com ');
select permitir_alta('extrano@otro.com');
select permitir_alta('vencido@otro.com');
do $$ begin
  begin perform 1 from altas; raise exception 'debio fallar'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local request.jwt.claim.sub = '';
update altas set vence = now() - interval '1 minute' where email = 'vencido@otro.com';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000b', 'vendedor@engel.com'),
  ('00000000-0000-0000-0000-00000000000c', 'extrano@otro.com');
do $$ declare mail text; begin
  foreach mail in array array['vencido@otro.com', 'vendedor@engel.com', 'otro@otro.com', null] loop
    begin
      insert into auth.users (email) values (mail);
      raise exception 'debio fallar';
    exception when others then assert sqlerrm like 'Registro cerrado%', sqlerrm; end;
  end loop;
end $$;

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

-- v12: el admin elige de quienes ve la actividad cada uno (nadie se sigue a si mismo)
update miembros set sigue = '{00000000-0000-0000-0000-00000000000b}' where email = 'admin@engel.com';
do $$ begin
  assert (select sigue from miembros where email = 'admin@engel.com') = '{00000000-0000-0000-0000-00000000000b}';
  begin
    update miembros set sigue = array[user_id] where email = 'vendedor@engel.com';
    raise exception 'debio fallar';
  exception when check_violation then null;
  end;
end $$;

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
select admin_cambiar_clave('00000000-0000-0000-0000-00000000000b', 'nueva12345');
reset role;
do $$ begin
  assert (select encrypted_password = extensions.crypt('nueva12345', encrypted_password) from auth.users
          where id = '00000000-0000-0000-0000-00000000000b'), 'la contraseña nueva funciona';
end $$;
set local role authenticated;
do $$ begin
  begin
    perform admin_cambiar_clave('00000000-0000-0000-0000-00000000000b', '123');
    raise exception 'debio fallar';
  exception when others then assert sqlerrm like '%al menos 10%', sqlerrm; end;
end $$;

-- El vendedor carga autos, papeles, interesados y una venta
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
insert into vehiculos (id, dominio, marca, modelo, anio, titular, publicado, precio, moneda)
values ('10000000-0000-0000-0000-000000000001', 'AB123CD', 'Toyota', 'Corolla', 2019, 'Perez SECRETO', true, 18000, 'USD'),
       ('10000000-0000-0000-0000-000000000002', 'ABC123', 'Ford', 'Ka', 2015, '', true, 9000000, 'ARS'),
       ('10000000-0000-0000-0000-000000000003', 'AA111AA', 'Fiat', 'Cronos', 2022, '', false, null, 'ARS');
-- v15: cada auto tiene un responsable; arranca siendo quien lo cargo y se puede cambiar
do $$ begin
  assert (select count(*) from vehiculos where responsable_id = '00000000-0000-0000-0000-00000000000b') = 3, 'el responsable es quien lo cargo';
  update vehiculos set responsable_id = '00000000-0000-0000-0000-00000000000a' where dominio = 'ABC123';
  assert (select responsable_id = '00000000-0000-0000-0000-00000000000a' and creado_por = '00000000-0000-0000-0000-00000000000b'
          from vehiculos where dominio = 'ABC123'), 'se puede cambiar el responsable y no cambia quien lo cargo';
end $$;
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
-- v9: avisado y contactado los pone la base (hora del servidor) y no se pueden cambiar despues
do $$
declare a timestamptz; c timestamptz;
begin
  assert (select contactado is not null and avisado is null from oportunidades), 'al crearla ya contactada queda la hora';
  update oportunidades set avisado = '2000-01-01', avisado_a = '00000000-0000-0000-0000-00000000000b';
  select avisado, contactado into a, c from oportunidades;
  assert a > '2001-01-01', 'la hora del aviso la pone la base';
  update oportunidades set avisado = '2000-01-01', avisado_a = null, contactado = null, estado = 'nueva';
  assert (select avisado = a and contactado = c and avisado_a = '00000000-0000-0000-0000-00000000000b' from oportunidades),
    'el aviso y el contacto no se pueden borrar ni cambiar';
end $$;
-- v14: fecha para volver a contactar en cada combinacion
update oportunidades set proximo_contacto = '2030-01-02';
do $$ begin assert (select proximo_contacto = '2030-01-02' from oportunidades), 'la combinacion guarda su fecha'; end $$;
-- v10: historial de contactos (v13: el autor lo pone la base, no se puede falsear)
insert into contactos (interesado_id, nota, creado_por) values ('30000000-0000-0000-0000-000000000002', 'Lo viene a ver el sábado', '00000000-0000-0000-0000-00000000000a');
update contactos set creado_por = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select creado_por from contactos) = '00000000-0000-0000-0000-00000000000b', 'queda quién lo anotó, aunque se mande otro';
  assert (select medio from contactos) = 'whatsapp';
  begin
    insert into contactos (interesado_id, medio) values ('30000000-0000-0000-0000-000000000002', 'paloma');
    raise exception 'debio fallar';
  exception when check_violation then null;
  end;
end $$;
-- Si se borra el comprador, se borran sus oportunidades
delete from interesados where id = '30000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from oportunidades) = 0, 'oportunidades borradas en cascada';
  assert (select count(*) from contactos) = 0, 'contactos borrados en cascada';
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
  begin
    perform permitir_alta('complice@otro.com');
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
update miembros set sigue = '{}' where email = 'admin@engel.com';
update config set valor = 'hackeado' where clave = 'nombre';
do $$ begin
  assert (select cardinality(sigue) from miembros where email = 'admin@engel.com') = 1, 'el vendedor no cambia quién ve su actividad';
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

-- La patente no se ve nunca en el catalogo, aunque este escrita en un texto (los mismos casos corren en tests/patentes.mjs)
create temp table casos_patente (texto text, dominio text, esperado text);
insert into casos_patente values
    ('Corolla XEI AB123CD', 'AB123CD', 'Corolla XEI'), -- patente
    ('ab 123 cd', 'AB123CD', ''), -- patente
    ('Impecable. Patente: AB-123-CD, al día', 'AB123CD', 'Impecable., al día'), -- patente
    ('Unico dueño (AB123CD) con service', 'AB123CD', 'Unico dueño con service'), -- patente
    ('Dominio AC 456 EF', 'AB123CD', ''), -- patente
    ('Vendo ABC123 como nuevo', '', 'Vendo como nuevo'), -- patente
    ('patente abc 123', '', ''), -- patente
    ('chapa Nº ABC-123 radicado en CABA', '', 'radicado en CABA'), -- patente
    ('Titular AF 901 KL impecable', '', 'Titular impecable'), -- patente
    ('Corsa FGH 456', '', 'Corsa'), -- patente
    ('Moto A123BCD lista', '', 'Moto lista'), -- patente
    ('Moto 456DFG lista', '', 'Moto lista'), -- patente
    ('dejamos AE777XY para ver', '', 'dejamos para ver'), -- patente
    ('GLA 200 Urban', 'AB123CD', 'GLA 200 Urban'), -- patente
    ('GLA200', '', 'GLA200'), -- patente
    ('BMW 320i Sport', '', 'BMW 320i Sport'), -- patente
    ('Highline 250 TSI', '', 'Highline 250 TSI'), -- patente
    ('TSI 250', '', 'TSI 250'), -- patente
    ('XTZ 125', '', 'XTZ 125'), -- patente
    ('1.4 AT 150 CV', '', '1.4 AT 150 CV'), -- patente
    ('CON 120.000 KM REALES', '', 'CON 120.000 KM REALES'), -- patente
    ('A250 AMG Line', '', 'A250 AMG Line'), -- patente
    ('2.0 Rebel GME AT9 4x4', '', '2.0 Rebel GME AT9 4x4'), -- patente
    ('Modelo 2019 patente al día', '', 'Modelo 2019 patente al día'), -- patente
    ('al 100 de su estado', '', 'al 100 de su estado'); -- patente
do $$ declare r record; begin
  for r in select *, ocultar_patente(texto, dominio) sale from casos_patente loop
    assert r.sale = r.esperado, format('patente: "%s" (%s) quedo "%s"', r.texto, r.dominio, r.sale);
  end loop;
end $$;
update vehiculos set version = 'XEI AB 123 CD', descripcion = 'Patente ab123cd. Impecable' where id = '10000000-0000-0000-0000-000000000001';
do $$ begin
  assert catalogo_publico()::text !~* 'ab.?123.?cd', 'el catalogo no muestra la patente escrita en un texto';
  assert catalogo_publico()::text like '%Impecable%', 'el resto del texto se sigue viendo';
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
-- v17: un auto entregado que vuelve a entrar queda en stock y se puede vender otra vez (una sola)
insert into ventas (id, vehiculo_id, estado) values ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'entregado');
update ventas set auto_volvio = true where id = '20000000-0000-0000-0000-000000000002';
do $$ begin
  assert jsonb_array_length(catalogo_publico()) = 2, 'el auto que volvio esta en stock';
  insert into ventas (id, vehiculo_id) values ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001');
  assert jsonb_array_length(catalogo_publico()) = 1, 'vendido otra vez: no aparece';
  begin
    insert into ventas (vehiculo_id) values ('10000000-0000-0000-0000-000000000001');
    raise exception 'debio fallar';
  exception when unique_violation then null; end;
end $$;
delete from ventas where id in ('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003');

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

-- Proveedores: sus autos no son nuestros, no salen en el catalogo aunque digan "publicado"
insert into proveedores (id, nombre, telefono) values ('40000000-0000-0000-0000-000000000001', 'Concesionaria SECRETA', '11 4444 5555');
insert into vehiculos (id, dominio, marca, modelo, anio, tenencia, proveedor_id, precio_proveedor, precio, moneda, publicado)
values ('10000000-0000-0000-0000-000000000004', 'AE444EE', 'Peugeot', '208', 2021, 'proveedor', '40000000-0000-0000-0000-000000000001', 777777, 20000, 'USD', true);
do $$ declare c jsonb; begin
  c := catalogo_publico();
  assert jsonb_array_length(c) = 2 and c::text not like '%10000000-0000-0000-0000-000000000004%', 'el auto del proveedor no se ve en el catalogo';
  assert c::text not like '%SECRETA%' and c::text not like '%777777%', 'el catalogo no muestra proveedor ni precio del proveedor';
  begin
    insert into vehiculos (dominio, tenencia) values ('AE555EE', 'cualquiera');
    raise exception 'debio fallar';
  exception when check_violation then null; end;
end $$;

-- Un usuario inactivo no ve nada
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  assert (select count(*) from vehiculos) = 0, 'inactivo no ve autos';
  assert (select count(*) from interesados) = 0, 'inactivo no ve interesados';
  assert (select count(*) from auditoria) = 0, 'inactivo no ve historial';
  assert (select count(*) from oportunidades) = 0, 'inactivo no ve oportunidades';
  assert (select count(*) from contactos) = 0, 'inactivo no ve contactos';
  assert (select count(*) from proveedores) = 0, 'inactivo no ve proveedores';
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
  begin
    perform count(*) from proveedores;
    raise exception 'debio fallar';
  exception when insufficient_privilege then null;
  end;
  assert jsonb_array_length(catalogo_publico()) = 2, 'anon ve el catalogo';
  assert catalogo_config()->>'nombre' is not null, 'anon ve el nombre de la concesionaria';
  assert version_esquema() = 17;
  assert pg_get_expr((select adbin from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
    where d.adrelid = 'public.ventas'::regclass and a.attname = 'fecha_venta'), 'public.ventas'::regclass) like '%Buenos_Aires%', 'la fecha de venta es la de Argentina';
end $$;

-- Tarea diaria (salud.yml, conexion directa como dueño de la base): fecha de entrega pasada -> entregado; la de hoy sigue igual
reset role;
set local request.jwt.claim.sub = '';
-- Tipos de vehiculo: acepta el furgon y rechaza uno que no existe
do $$ begin
  insert into vehiculos (dominio, tipo, marca, modelo) values ('AF900FF', 'furgon', 'Renault', 'Master');
  delete from vehiculos where dominio = 'AF900FF';
  begin
    insert into vehiculos (tipo) values ('nave');
    raise exception 'debio fallar';
  exception when check_violation then null;
  end;
end $$;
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

-- ---------------------------------------------------------------------
-- Seguridad de acceso
-- ---------------------------------------------------------------------
reset role;
set local request.jwt.claim.sub = '';
insert into auth.sessions (id, user_id, ip, user_agent) values
  ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '200.1.1.1', 'Chrome admin'),
  ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '200.2.2.2', 'Celular vendedor'),
  ('30000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', '200.2.2.3', 'Compu vendedor');
set local role authenticated;

-- Sesion valida y sin verificacion en dos pasos activada: entra
set local request.jwt.claim.sub = '';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","session_id":"30000000-0000-0000-0000-00000000000b","aal":"aal1"}';
do $$ begin assert (select count(*) from vehiculos) > 0, 'sesion valida ve los datos'; end $$;

-- Una sesion cerrada (o inventada) ya no sirve, aunque el token siga "vigente"
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","session_id":"39999999-0000-0000-0000-000000000000","aal":"aal1"}';
do $$ begin assert (select count(*) from vehiculos) = 0, 'sesion inexistente no ve nada'; end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","session_id":"no-es-un-id","aal":"aal1"}';
do $$ begin assert (select count(*) from vehiculos) = 0, 'session_id basura no ve nada'; end $$;

-- Registro de ingresos: se anota y no se puede tocar a mano
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","session_id":"30000000-0000-0000-0000-00000000000b","aal":"aal1"}';
select registrar_ingreso();
select registrar_ingreso();
do $$ begin
  assert (select count(*) from ingresos) = 1, 'un ingreso anotado (sin repetir por recargar)';
  assert (select count(*) from vehiculos) > 0, 'con la sesion abierta ve los datos (solo contraseña, sin codigo)';
  begin
    insert into ingresos (user_id) values ('00000000-0000-0000-0000-00000000000b');
    raise exception 'debio fallar';
  exception when insufficient_privilege then null;
  end;
  delete from auditoria;  -- no da error, pero no borra nada (no hay regla que lo permita)
  update auditoria set accion = 'trucho';
  assert not exists (select 1 from auditoria where accion = 'trucho'), 'el historial no se puede cambiar';
  assert (select count(*) from auditoria) > 0, 'el historial no se puede borrar';
  assert jsonb_array_length(seguridad()->'usuarios') = 1, 'el vendedor solo ve su propia seguridad';
  begin
    perform cerrar_sesiones('00000000-0000-0000-0000-00000000000a');
    raise exception 'debio fallar';
  exception when others then assert sqlerrm like 'Solo un administrador%', sqlerrm; end;
end $$;

-- El administrador ve todo y puede cerrar sesiones a distancia
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","session_id":"30000000-0000-0000-0000-00000000000a","aal":"aal1"}';
do $$ declare r jsonb := seguridad(); begin
  assert jsonb_array_length(r->'usuarios') = 3, 'el admin ve a todos';
  assert jsonb_array_length(r->'ingresos') = 1, 'el admin ve los ingresos';
  assert not (r::text like '%hmac%' or r::text like '%refresh_token%'), 'no salen claves internas de las sesiones';
  assert (select bool_or(s->>'ip' = '200.2.2.2') from jsonb_array_elements(r->'usuarios') u, jsonb_array_elements(u->'sesiones') s), 'muestra la IP de cada sesion';
  assert cerrar_sesiones('00000000-0000-0000-0000-00000000000b') = 2, 'cierra las dos sesiones del vendedor';
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","session_id":"30000000-0000-0000-0000-00000000000b","aal":"aal1"}';
do $$ begin assert (select count(*) from vehiculos) = 0, 'con la sesion cerrada por el admin ya no ve nada'; end $$;

reset role;
insert into auth.sessions (id, user_id) values ('30000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000000b');

-- Al desactivar a alguien se le cierran las sesiones
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","session_id":"30000000-0000-0000-0000-00000000000a","aal":"aal1"}';
update miembros set activo = false where user_id = '00000000-0000-0000-0000-00000000000b';
reset role;
do $$ begin
  assert not exists (select 1 from auth.sessions where user_id = '00000000-0000-0000-0000-00000000000b'), 'desactivado: sesiones cerradas';
end $$;
set local role anon;
set local request.jwt.claims = '{}';
do $$ begin
  begin perform seguridad(); raise exception 'debio fallar'; exception when insufficient_privilege then null; end;
  begin perform es_miembro(); raise exception 'debio fallar'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Lo que no se cierra a mano queda abierto para cualquiera: se revisa todo, tambien lo que se agregue mas adelante
do $$ declare abierto text; begin
  select string_agg(p.oid::regprocedure::text, ', ') into abierto from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
    and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in ('catalogo_publico', 'catalogo_config', 'version_esquema');
  assert abierto is null, 'sin usuario se puede llamar a: ' || abierto;
  select string_agg(c.relname, ', ') into abierto from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
    and has_table_privilege('anon', c.oid, 'select, insert, update, delete');
  assert abierto is null, 'sin usuario se puede tocar: ' || abierto;
  select string_agg(c.relname, ', ') into abierto from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
  assert abierto is null, 'tablas sin reglas de acceso: ' || abierto;
  select string_agg(c.relname, ', ') into abierto from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and has_table_privilege('authenticated', c.oid, 'truncate');
  assert abierto is null, 'un vendedor puede vaciar: ' || abierto;
end $$;
do $$ begin
  assert (select allowed_mime_types from storage.buckets where id = 'fotos') = array['image/jpeg', 'image/png', 'image/webp'], 'fotos: solo imagenes';
  assert (select file_size_limit from storage.buckets where id = 'documentos') = 31457280, 'documentos: limite de tamaño';
end $$;

rollback;
\echo 'PRUEBAS SQL OK'
