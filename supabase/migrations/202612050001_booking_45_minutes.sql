begin;

-- À exécuter uniquement lors d'une bascule coordonnée avec le nouveau site.
lock table public.appointments, public.availability in access exclusive mode;

create function public.booking_local_start(p_date date, p_time text)
returns timestamp
language sql immutable strict
set search_path = ''
as $$
  select case when p_time ~ '^([01][0-9]|2[0-3])[h:][0-5][0-9]$'
    then p_date + pg_catalog.make_time(
      substring(p_time, 1, 2)::integer, substring(p_time, 4, 2)::integer, 0)
  end
$$;

do $$
begin
  if exists (
    select 1 from public.appointments
    where public.booking_local_start(date, time) is null
  ) or exists (
    select 1 from public.availability
    where active and public.booking_local_start(date, time) is null
  ) then
    raise exception 'Dates ou heures invalides dans la grille ou les rendez-vous';
  end if;
end
$$;

-- Les heures de début historiques sont conservées exactement.
alter table public.appointments
  add column duration_minutes integer not null default 60;
alter table public.appointments
  alter column duration_minutes set default 45,
  add constraint appointments_duration_valid check (duration_minutes in (45, 60)),
  add constraint appointments_start_valid
    check (public.booking_local_start(date, time) is not null),
  add constraint appointments_no_overlap exclude using gist (
    tsrange(
      public.booking_local_start(date, time),
      public.booking_local_start(date, time) + pg_catalog.make_interval(mins => duration_minutes),
      '[)'
    ) with &&
  );

-- Hypothèse à confirmer lors de l'audit : une ligne inactive qui coïncide
-- avec un RDV représente un bloc d'ouverture consommé par l'ancien site.
update public.availability a
set active = true
where a.active is false and exists (
  select 1 from public.appointments b
  where public.booking_local_start(b.date, b.time) = public.booking_local_start(a.date, a.time)
);

create function public.booking_open_periods(p_day date)
returns tsmultirange
language sql stable
set search_path = ''
as $$
  select pg_catalog.range_agg(pg_catalog.tsrange(
    public.booking_local_start(a.date, a.time),
    public.booking_local_start(a.date, a.time) + interval '1 hour', '[)'
  ))
  from public.availability a
  where a.date = p_day and a.active
    and public.booking_local_start(a.date, a.time) is not null
$$;

create function public.booking_slots(p_day date, p_appointment_id bigint default null)
returns table (id text, "date" date, "time" text)
language sql stable security definer
set search_path = ''
as $$
  with settings as (
    select public.booking_open_periods(p_day) as opening,
      pg_catalog.make_interval(mins => case when p_appointment_id is null then 45 else
        (select duration_minutes from public.appointments where appointments.id = p_appointment_id)
      end) as duration
  ), occupied as (
    select pg_catalog.range_agg(pg_catalog.tsrange(
      public.booking_local_start(a.date, a.time),
      public.booking_local_start(a.date, a.time) + pg_catalog.make_interval(mins => a.duration_minutes),
      '[)'
    )) as periods
    from public.appointments a
    where a.date between p_day - 1 and p_day
      and a.id is distinct from p_appointment_id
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

create function public.booking_validate_appointment()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  starts_at timestamp;
begin
  if tg_op = 'INSERT' then
    new.duration_minutes := 45;
  else
    new.duration_minutes := old.duration_minutes;
    if new.date is not distinct from old.date and new.time is not distinct from old.time then
      return new;
    end if;
  end if;

  starts_at := public.booking_local_start(new.date, new.time);

  -- Empêche une fermeture concurrente entre le contrôle et l'enregistrement.
  lock table public.availability in share mode;
  if starts_at is null
    or starts_at <= (pg_catalog.now() at time zone 'Europe/Paris')
    or extract(minute from starts_at)::integer % 15 <> 0
    or not coalesce(public.booking_open_periods(new.date) @> pg_catalog.tsrange(
      starts_at, starts_at + pg_catalog.make_interval(mins => new.duration_minutes), '[)'
    ), false)
  then
    raise exception 'Ce créneau est indisponible' using errcode = '23514';
  end if;
  new.time := pg_catalog.to_char(starts_at, 'HH24"h"MI');
  return new;
end
$$;

create trigger booking_validate_appointment
before insert or update of date, time, duration_minutes on public.appointments
for each row execute function public.booking_validate_appointment();

revoke all on function public.booking_open_periods(date) from public;
revoke all on function public.booking_validate_appointment() from public;
revoke all on function public.booking_slots(date, bigint) from public;
grant execute on function public.booking_slots(date, bigint) to anon, authenticated;

commit;
