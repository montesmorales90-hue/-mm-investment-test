-- MM Investment · autorizar al propietario (se corre UNA vez, después de crear tu usuario en Authentication → Users).
-- Cambia TU_CORREO_AQUI por tu correo SOLO en el SQL Editor de Supabase. No guardes tu correo en este archivo ni en GitHub.
insert into public.mmi_allowed (user_id, note)
select id, 'propietario' from auth.users where lower(email) = lower('TU_CORREO_AQUI')
on conflict (user_id) do nothing;

-- Debe salir autorizados = 1.
select count(*) as autorizados from public.mmi_allowed;
