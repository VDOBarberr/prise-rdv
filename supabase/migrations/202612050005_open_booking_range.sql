begin;

create function public.open_booking_range(p_day date, p_start text, p_end text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  starts_at timestamp := public.booking_local_start(p_day, p_start);
  ends_at timestamp := public.booking_local_start(p_day, p_end);
  target_period tsrange;
  weekday_name text;
  remaining tsmultirange;
begin
  if not public.is_booking_staff() then
    raise exception 'Réservé au personnel' using errcode = '42501';
  end if;
  if starts_at is null or ends_at is null or not isfinite(starts_at) or not isfinite(ends_at)
    or ends_at - starts_at < interval '45 minutes'
    or extract(minute from starts_at)::integer % 15 <> 0
    or extract(minute from ends_at)::integer % 15 <> 0
    or ends_at <= now() at time zone 'Europe/Paris'
  then
    raise exception 'Plage horaire invalide' using errcode = '22023';
  end if;

  target_period := tsrange(starts_at, ends_at, '[)');
  weekday_name := (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])[extract(isodow from p_day)::integer];
  lock table public.availability in share row exclusive mode;
  select tsmultirange(target_period) - coalesce(range_agg(tsrange(
    public.booking_local_start(a.date,a.time),
    public.booking_local_start(a.date,a.time) + make_interval(mins => a.opening_minutes),
    '[)'
  )), '{}'::tsmultirange) into remaining
  from public.availability a
  where a.date=p_day and a.active and public.booking_local_start(a.date,a.time) is not null;

  insert into public.availability (date,day,time,active,opening_minutes)
  select p_day,weekday_name,to_char(piece.start,'HH24"h"MI'),true,
    (extract(epoch from least(upper(r.period),piece.start + interval '1 hour') - piece.start) / 60)::integer
  from unnest(remaining) r(period)
  cross join lateral generate_series(lower(r.period),upper(r.period) - interval '1 minute',interval '1 hour') piece(start);
end
$$;
revoke all on function public.open_booking_range(date,text,text) from public, anon;
grant execute on function public.open_booking_range(date,text,text) to authenticated;

commit;
