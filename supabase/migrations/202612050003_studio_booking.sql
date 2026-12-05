begin;

create schema booking_admin;
revoke all on schema booking_admin from public, anon, authenticated;
create table booking_admin.staff (user_id uuid primary key references auth.users(id) on delete cascade);
do $$
begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Le compte administrateur doit être identifié avant la migration.';
  end if;
  insert into booking_admin.staff select id from auth.users;
end
$$;

create function public.is_booking_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from booking_admin.staff s where s.user_id = auth.uid())
$$;
revoke all on function public.is_booking_staff() from public, anon;
grant execute on function public.is_booking_staff() to authenticated;

create function booking_admin.phone_digits(value text)
returns text language sql immutable strict set search_path = '' as $$
  select case
    when digits ~ '^33[0-9]{9}$' then '0' || substring(digits, 3)
    when digits ~ '^0033[0-9]{9}$' then '0' || substring(digits, 5)
    else digits
  end
  from (select pg_catalog.regexp_replace(value, '[^0-9]', '', 'g') as digits) cleaned
$$;

create function public.find_booking(p_name text, p_phone text)
returns table(id bigint, service text, "date" date, "time" text, status text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.service, a.date, a.time, a.status
  from public.appointments a
  where char_length(btrim(p_name)) between 2 and 120
    and char_length(booking_admin.phone_digits(p_phone)) between 10 and 15
    and lower(regexp_replace(btrim(a.name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g'))
    and booking_admin.phone_digits(a.phone) = booking_admin.phone_digits(p_phone)
  order by a.date desc, a.time desc
  limit 50
$$;
revoke all on function public.find_booking(text, text) from public;
grant execute on function public.find_booking(text, text) to anon, authenticated;

alter table public.appointments
  drop constraint appointments_no_overlap,
  add constraint appointments_no_overlap exclude using gist (
    tsrange(public.booking_local_start(date, time),
      public.booking_local_start(date, time) + pg_catalog.make_interval(mins => duration_minutes), '[)') with &&
  ) where (status is distinct from 'Annulé' and status is distinct from 'Absent');

create function public.block_booking_range(p_day date, p_start text, p_end text)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  starts_at timestamp := public.booking_local_start(p_day, p_start);
  ends_at timestamp := public.booking_local_start(p_day, p_end);
  target_period tsrange;
  weekday_name text;
  previous_slots text[];
  closed_count integer;
begin
  if not public.is_booking_staff() then
    raise exception 'Réservé au personnel' using errcode = '42501';
  end if;
  if starts_at is null or ends_at is null or ends_at <= starts_at then
    raise exception 'Plage horaire invalide' using errcode = '22023';
  end if;
  target_period := pg_catalog.tsrange(starts_at, ends_at, '[)');
  weekday_name := (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])[extract(isodow from p_day)::integer];

  lock table public.availability in share row exclusive mode;
  select array_agg(s.time) into previous_slots from public.booking_slots(p_day) s;

  with removed as (
    delete from public.availability a
    where a.date = p_day and a.active and public.booking_local_start(a.date,a.time) is not null
      and pg_catalog.tsrange(public.booking_local_start(a.date,a.time),
        public.booking_local_start(a.date,a.time) + pg_catalog.make_interval(mins => a.opening_minutes), '[)') && target_period
    returning public.booking_local_start(a.date,a.time) as starts_at, a.opening_minutes
  ), remaining as (
    select unnest(coalesce(range_agg(tsrange(r.starts_at,
      r.starts_at + make_interval(mins => r.opening_minutes), '[)')), '{}'::tsmultirange) - tsmultirange(target_period)) as period
    from removed r
  )
  insert into public.availability (date,day,time,active,opening_minutes)
  select p_day,weekday_name,to_char(piece.start,'HH24"h"MI'),true,
    (extract(epoch from least(upper(r.period),piece.start + interval '1 hour') - piece.start) / 60)::integer
  from remaining r
  cross join lateral generate_series(lower(r.period),upper(r.period) - interval '1 minute',interval '1 hour') piece(start);

  select count(*) into closed_count
  from unnest(previous_slots) t(slot_time)
  where not exists (select 1 from public.booking_slots(p_day) s where s.time = t.slot_time);
  return closed_count;
end
$$;
revoke all on function public.block_booking_range(date,text,text) from public, anon;
grant execute on function public.block_booking_range(date,text,text) to authenticated;

-- Booking and address lookups are available to the customer through dedicated RPCs.
-- Direct reads and changes are restricted in the post-release migration.

create or replace function public.booking_slots(p_day date, p_appointment_id bigint default null)
returns table (id text, "date" date, "time" text)
language sql stable security definer
set search_path = ''
as $$
  with request as (
    select case when public.is_booking_staff() then p_appointment_id end as appointment_id
  ), settings as (
    select public.booking_open_periods(p_day) as opening,
      pg_catalog.make_interval(mins => case when request.appointment_id is null then 45 else
        (select duration_minutes from public.appointments where appointments.id = request.appointment_id)
      end) as duration
    from request
  ), occupied as (
    select pg_catalog.range_agg(pg_catalog.tsrange(
      public.booking_local_start(a.date, a.time),
      public.booking_local_start(a.date, a.time) + pg_catalog.make_interval(mins => a.duration_minutes),
      '[)'
    )) as periods
    from public.appointments a cross join request
    where a.date between p_day - 1 and p_day
      and a.id is distinct from request.appointment_id
      and a.status is distinct from 'Annulé' and a.status is distinct from 'Absent'
  ), gaps as (
    select settings.duration, gap.period
    from settings cross join occupied
    cross join pg_catalog.unnest(settings.opening - coalesce(occupied.periods, '{}'::tsmultirange))
      as gap(period)
    where settings.duration is not null
  )
  select pg_catalog.to_char(s.start_at, 'YYYY-MM-DD"T"HH24:MI'), p_day,
    pg_catalog.to_char(s.start_at, 'HH24"h"MI')
  from gaps
  cross join lateral (
    select pg_catalog.date_bin(interval '15 minutes', lower(gaps.period), p_day::timestamp) as rounded_start
  ) as grid
  cross join pg_catalog.generate_series(
    case when grid.rounded_start < lower(gaps.period)
      then grid.rounded_start + interval '15 minutes' else grid.rounded_start end,
    upper(gaps.period) - gaps.duration,
    gaps.duration
  ) as s(start_at)
  where s.start_at::date = p_day
    and s.start_at > (pg_catalog.now() at time zone 'Europe/Paris')
  order by s.start_at
$$;

commit;
