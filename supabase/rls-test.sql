-- MM Investment · prueba de acceso no autorizado (correr en el SQL Editor DESPUÉS de schema.sql y ANTES de cargar datos reales).
-- Simula: sin sesión (anon), el propietario A, otro usuario autorizado B y un usuario no autorizado C.
-- Todo lo que la prueba escribe se deshace al final (no deja filas ni usuarios de prueba). Debe salir "ok = true" en todas las filas.
create temp table if not exists mmi_rls_result (n int, prueba text, ok boolean, detalle text);
truncate mmi_rls_result;

do $test$
declare
  a uuid := '00000000-0000-4000-8000-00000000000a';
  b uuid := '00000000-0000-4000-8000-00000000000b';
  c uuid := '00000000-0000-4000-8000-00000000000c';
  res text[] := '{}';
  k int;
begin
  begin
    -- Preparación (como dueño de la base): A y B autorizados, C no.
    insert into public.mmi_allowed (user_id, note) values (a, 'prueba A'), (b, 'prueba B') on conflict do nothing;

    -- 1. anon no puede leer
    perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('request.jwt.claim.sub', '', true);
    set local role anon;
    begin perform 1 from public.mmi_docs limit 1; res := res || array['1|anon no lee|false|leyó'];
    exception when insufficient_privilege then res := res || array['1|anon no lee|true|permiso denegado']; end;
    -- 2. anon no puede escribir
    begin insert into public.mmi_docs (owner, path, coll, doc_id, data) values (a, 'zz/x1', 'zz', 'x1', '{}'); res := res || array['2|anon no escribe|false|escribió'];
    exception when insufficient_privilege then res := res || array['2|anon no escribe|true|permiso denegado']; end;
    -- 3. anon no puede consultar identidad
    begin perform public.mmi_whoami(); res := res || array['3|anon sin identidad|false|respondió'];
    exception when insufficient_privilege then res := res || array['3|anon sin identidad|true|permiso denegado']; end;
    reset role;

    -- 4. A (autorizado) escribe y lee lo suyo
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', a::text, true);
    set local role authenticated;
    insert into public.mmi_docs (owner, path, coll, doc_id, data) values (a, 'ds/base2027/txns/prueba', 'ds/base2027/txns', 'prueba', '{"v":1}');
    select count(*) into k from public.mmi_docs where path = 'ds/base2027/txns/prueba';
    res := res || array['4|A escribe y lee lo suyo|' || (k = 1)::text || '|' || k || ' fila'];
    -- 5. A no puede borrar (sin borrados definitivos)
    begin delete from public.mmi_docs where path = 'ds/base2027/txns/prueba'; res := res || array['5|A no borra|false|borró'];
    exception when insufficient_privilege then res := res || array['5|A no borra|true|permiso denegado']; end;
    -- 6. A no puede pasar su fila a otro dueño (el trigger conserva el dueño)
    update public.mmi_docs set owner = b where path = 'ds/base2027/txns/prueba';
    select count(*) into k from public.mmi_docs where path = 'ds/base2027/txns/prueba' and owner = a;
    res := res || array['6|el dueño no cambia|' || (k = 1)::text || '|' || k];
    -- 7. A no puede leer la lista de autorizados
    begin perform 1 from public.mmi_allowed limit 1; res := res || array['7|A no lee autorizados|false|leyó'];
    exception when insufficient_privilege then res := res || array['7|A no lee autorizados|true|permiso denegado']; end;
    reset role;

    -- 8-10. B (otro usuario autorizado) no ve, no cambia y no escribe como A
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', b::text, true);
    set local role authenticated;
    select count(*) into k from public.mmi_docs where owner = a;
    res := res || array['8|B no ve datos de A|' || (k = 0)::text || '|' || k || ' filas'];
    update public.mmi_docs set data = '{"hack":1}' where owner = a; get diagnostics k = row_count;
    res := res || array['9|B no cambia datos de A|' || (k = 0)::text || '|' || k || ' filas'];
    begin insert into public.mmi_docs (owner, path, coll, doc_id, data) values (a, 'zz/x2', 'zz', 'x2', '{}'); res := res || array['10|B no escribe como A|false|escribió'];
    exception when insufficient_privilege then res := res || array['10|B no escribe como A|true|RLS lo bloqueó']; end;
    reset role;

    -- 11-12. C (con sesión pero NO autorizado) no ve ni escribe nada
    perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', c::text, true);
    set local role authenticated;
    select count(*) into k from public.mmi_docs;
    res := res || array['11|C no autorizado no ve nada|' || (k = 0)::text || '|' || k || ' filas'];
    begin insert into public.mmi_docs (owner, path, coll, doc_id, data) values (c, 'zz/x3', 'zz', 'x3', '{}'); res := res || array['12|C no autorizado no escribe|false|escribió'];
    exception when insufficient_privilege then res := res || array['12|C no autorizado no escribe|true|RLS lo bloqueó']; end;
    reset role;

    raise exception using errcode = 'P0001', message = 'mmi_deshacer_prueba';
  exception when raise_exception then
    if sqlerrm <> 'mmi_deshacer_prueba' then raise; end if;
  end;
  -- Aquí ya se deshizo todo lo escrito por la prueba.
  insert into mmi_rls_result select split_part(x, '|', 1)::int, split_part(x, '|', 2), split_part(x, '|', 3)::boolean, split_part(x, '|', 4) from unnest(res) as x;
end
$test$;

select n, prueba, ok, detalle from mmi_rls_result order by n;
