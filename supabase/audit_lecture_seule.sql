-- Diagnostic en lecture seule. Aucun nom, téléphone ou e-mail n'est sélectionné.
begin read only;

select current_setting('server_version') as postgres_version;

select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('appointments', 'availability', 'services')
order by table_name, ordinal_position;

select c.relname as table_name, o.conname, pg_get_constraintdef(o.oid) as definition
from pg_constraint o join pg_class c on c.oid = o.conrelid
where c.oid in ('public.appointments'::regclass, 'public.availability'::regclass);

select c.relname as table_name, c.relrowsecurity, c.relforcerowsecurity
from pg_class c
where c.oid in ('public.appointments'::regclass, 'public.availability'::regclass);

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename in ('appointments', 'availability');

select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('appointments', 'availability')
  and grantee in ('anon', 'authenticated', 'PUBLIC')
order by table_name, grantee, privilege_type;

-- Le corps des fonctions et les paramètres des déclencheurs peuvent contenir des secrets.
select c.relname as table_name, t.tgname, t.tgenabled,
  n.nspname || '.' || p.proname as trigger_function
from pg_trigger t join pg_class c on c.oid = t.tgrelid
join pg_proc p on p.oid = t.tgfoid
join pg_namespace n on n.oid = p.pronamespace
where not t.tgisinternal
  and c.oid in ('public.appointments'::regclass, 'public.availability'::regclass);

select status, count(*) from public.appointments group by status;

with parsed as (
  select id, case when time ~ '^([01][0-9]|2[0-3])[h:][0-5][0-9]$'
    then date + make_time(substring(time, 1, 2)::integer, substring(time, 4, 2)::integer, 0)
  end as starts_at
  from public.appointments
)
select count(*) filter (where starts_at is null) as rendez_vous_sans_heure_valide,
  (select count(*) from parsed b join parsed c
    on b.id < c.id and b.starts_at < c.starts_at + interval '1 hour'
      and c.starts_at < b.starts_at + interval '1 hour') as chevauchements_historiques
from parsed;

select count(*) filter (where a.active and
  (a.date is null or a.time is null or a.time !~ '^([01][0-9]|2[0-3])[h:][0-5][0-9]$')
) as blocs_ouverts_invalides,
count(*) filter (where a.active is false and exists (
  select 1 from public.appointments b where b.date = a.date
    and replace(b.time, ':', 'h') = replace(a.time, ':', 'h')
)) as blocs_inactifs_avec_rendez_vous,
count(*) filter (where a.active is not true and not exists (
  select 1 from public.appointments b where b.date = a.date
    and replace(b.time, ':', 'h') = replace(a.time, ':', 'h')
)) as blocs_inactifs_sans_rendez_vous
from public.availability a;

rollback;
