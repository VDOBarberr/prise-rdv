begin;

-- Conserve exactement les plages ouvertes par les anciennes commandes admin.
alter table public.availability
  add column opening_minutes integer not null default 60,
  add constraint availability_opening_minutes_valid check (opening_minutes between 1 and 60);

create or replace function public.booking_open_periods(p_day date)
returns tsmultirange
language sql stable
set search_path = ''
as $$
  select pg_catalog.range_agg(pg_catalog.tsrange(
    public.booking_local_start(a.date, a.time),
    public.booking_local_start(a.date, a.time) + pg_catalog.make_interval(mins => a.opening_minutes),
    '[)'
  ))
  from public.availability a
  where a.date = p_day and a.active
    and public.booking_local_start(a.date, a.time) is not null
$$;

create function public.set_booking_opening(p_day date, p_time text, p_open boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  starts_at timestamp := public.booking_local_start(p_day, p_time);
  target_period tsrange;
  remaining tsmultirange;
  weekday_name text;
begin
  if p_open is null or starts_at is null or not pg_catalog.isfinite(starts_at)
     or extract(minute from starts_at)::integer % 15 <> 0
     or starts_at + interval '45 minutes' > p_day::timestamp + interval '1 day'
  then
    raise exception 'Plage horaire invalide' using errcode = '22023';
  end if;

  target_period := pg_catalog.tsrange(starts_at, starts_at + interval '45 minutes', '[)');
  weekday_name := (array['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])[
    extract(isodow from p_day)::integer
  ];

  -- Sérialise les changements de disponibilités et attend les réservations en cours.
  lock table public.availability in share row exclusive mode;

  if p_open then
    select pg_catalog.tsmultirange(target_period) - coalesce(pg_catalog.range_agg(
      pg_catalog.tsrange(public.booking_local_start(a.date, a.time),
        public.booking_local_start(a.date, a.time) + pg_catalog.make_interval(mins => a.opening_minutes), '[)')
    ), '{}'::tsmultirange)
    into remaining
    from public.availability a
    where a.date = p_day and a.active
      and public.booking_local_start(a.date, a.time) is not null;
  else
    with removed as (
      delete from public.availability a
      where a.date = p_day and a.active
        and public.booking_local_start(a.date, a.time) is not null
        and pg_catalog.tsrange(public.booking_local_start(a.date, a.time),
          public.booking_local_start(a.date, a.time) + pg_catalog.make_interval(mins => a.opening_minutes), '[)')
          && target_period
      returning public.booking_local_start(a.date, a.time) as starts_at, a.opening_minutes
    )
    select coalesce(pg_catalog.range_agg(pg_catalog.tsrange(
      r.starts_at, r.starts_at + pg_catalog.make_interval(mins => r.opening_minutes), '[)'
    )), '{}'::tsmultirange) - pg_catalog.tsmultirange(target_period)
    into remaining
    from removed r;
  end if;

  insert into public.availability (date, day, time, active, opening_minutes)
  select p_day, weekday_name, pg_catalog.to_char(lower(piece.period), 'HH24"h"MI'), true,
    (extract(epoch from upper(piece.period) - lower(piece.period)) / 60)::integer
  from pg_catalog.unnest(remaining) as piece(period);
end
$$;

revoke all on function public.set_booking_opening(date, text, boolean) from public, anon;
grant execute on function public.set_booking_opening(date, text, boolean) to authenticated;

commit;
