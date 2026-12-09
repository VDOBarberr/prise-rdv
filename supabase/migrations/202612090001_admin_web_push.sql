begin;

create schema booking_push;
revoke all on schema booking_push from public, anon, authenticated;

create table booking_push.devices (
  id bigint generated always as identity primary key,
  owner_id uuid not null references booking_admin.staff(user_id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  last_test_at timestamptz
);

create table booking_push.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('booked', 'changed', 'cancelled', 'test')),
  client_name text,
  service text,
  booking_date date,
  booking_time text
);

create table booking_push.deliveries (
  event_id bigint references booking_push.events(id) on delete cascade,
  device_id bigint references booking_push.devices(id) on delete cascade,
  attempted_at timestamptz,
  primary key (event_id, device_id)
);
create index on booking_push.deliveries (event_id, device_id) where attempted_at is null;
create index on booking_push.deliveries (device_id);
create index on booking_push.events (created_at);

alter table booking_push.devices enable row level security;
alter table booking_push.events enable row level security;
alter table booking_push.deliveries enable row level security;

-- Tables are private and deny direct access. The RPCs enforce ownership at the boundary.
revoke all on all tables in schema booking_push from public, anon, authenticated;

create function public.booking_push_device(p_action text, p_endpoint text, p_p256dh text default null, p_auth text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_device bigint;
  v_event bigint;
begin
  if not public.is_booking_staff() then
    raise exception 'Accès réservé au salon' using errcode = '42501';
  end if;

  if p_action = 'enable' then
    if p_endpoint is null or length(p_endpoint) > 2048
      or p_endpoint !~ '^https://(([a-z0-9-]+[.])*push[.]apple[.]com|fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])+notify[.]windows[.]com)/[^[:space:]#]+$'
      or p_p256dh is null or p_p256dh !~ '^B[A-Za-z0-9_-]{86}$'
      or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then
      raise exception 'Abonnement Push invalide' using errcode = '22023';
    end if;
    insert into booking_push.devices as d (owner_id, endpoint, p256dh, auth_key)
      values (v_user, p_endpoint, p_p256dh, p_auth)
      on conflict (endpoint) do update set p256dh = excluded.p256dh, auth_key = excluded.auth_key
        where d.owner_id = v_user
      returning id into v_device;
    return v_device is not null;
  elsif p_action = 'status' then
    return exists (select 1 from booking_push.devices where endpoint = p_endpoint and owner_id = v_user);
  elsif p_action = 'disable' then
    delete from booking_push.devices where endpoint = p_endpoint and owner_id = v_user;
    return found;
  elsif p_action = 'test' then
    update booking_push.devices set last_test_at = clock_timestamp()
      where endpoint = p_endpoint and owner_id = v_user
        and (last_test_at is null or last_test_at < clock_timestamp() - interval '1 minute')
      returning id into v_device;
    if v_device is null then return false; end if;
    insert into booking_push.events(kind) values ('test') returning id into v_event;
    insert into booking_push.deliveries(event_id, device_id) values (v_event, v_device);
    return true;
  end if;
  raise exception 'Action Push invalide' using errcode = '22023';
end;
$$;
revoke all on function public.booking_push_device(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.booking_push_device(text, text, text, text) to authenticated;

create function booking_push.queue_appointment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_appointment public.appointments;
  v_event bigint;
begin
  if tg_op = 'INSERT' then
    if coalesce(new.status, 'Confirmé') <> 'Confirmé' then return null; end if;
    v_appointment := new;
    v_kind := 'booked';
  elsif tg_op = 'DELETE' then
    if coalesce(old.status, 'Confirmé') <> 'Confirmé' then return null; end if;
    v_appointment := old;
    v_kind := 'cancelled';
  else
    v_appointment := new;
    if new.status = 'Annulé' and old.status is distinct from new.status then
      v_kind := 'cancelled';
    elsif coalesce(new.status, 'Confirmé') = 'Confirmé'
      and row(new.name, new.service, new.date, new.time, new.phone, new.email, coalesce(new.status, 'Confirmé'))
        is distinct from row(old.name, old.service, old.date, old.time, old.phone, old.email, coalesce(old.status, 'Confirmé')) then
      v_kind := 'changed';
    else
      return null;
    end if;
  end if;

  if not exists (select 1 from booking_push.devices) then return null; end if;
  insert into booking_push.events(kind, client_name, service, booking_date, booking_time)
    values (v_kind, left(v_appointment.name, 120), left(v_appointment.service, 120), v_appointment.date, left(v_appointment.time, 16))
    returning id into v_event;
  insert into booking_push.deliveries(event_id, device_id)
    select v_event, id from booking_push.devices order by id for key share
    on conflict do nothing;
  return null;
end;
$$;
revoke all on function booking_push.queue_appointment() from public, anon, authenticated;
create trigger booking_push_queue after insert or update or delete on public.appointments
  for each row execute function booking_push.queue_appointment();

create function public.booking_push_claim()
returns table (
  event_id text, device_id text, endpoint text, p256dh text, auth_key text,
  kind text, client_name text, service text, booking_date date, booking_time text
)
language sql security definer set search_path = '' as $$
  with batch as (
    select q.event_id, q.device_id from booking_push.deliveries q
    join booking_push.events e on e.id = q.event_id
    where q.attempted_at is null and e.created_at >= now() - interval '15 minutes'
    order by q.event_id, q.device_id
    limit 30 for update of q skip locked
  ), claimed as (
    update booking_push.deliveries q set attempted_at = clock_timestamp() from batch b
    where q.event_id = b.event_id and q.device_id = b.device_id
    returning q.event_id, q.device_id
  )
  select e.id::text, d.id::text, d.endpoint, d.p256dh, d.auth_key,
    e.kind, e.client_name, e.service, e.booking_date, e.booking_time
  from claimed c join booking_push.events e on e.id = c.event_id
  join booking_push.devices d on d.id = c.device_id
  join booking_admin.staff s on s.user_id = d.owner_id;
$$;

create function public.booking_push_expire(p_device_id bigint, p_endpoint text, p_auth text)
returns void language sql security definer set search_path = '' as $$
  delete from booking_push.devices where id = p_device_id and endpoint = p_endpoint and auth_key = p_auth;
$$;

revoke all on function public.booking_push_claim(), public.booking_push_expire(bigint, text, text) from public, anon, authenticated, service_role;
grant execute on function public.booking_push_claim(), public.booking_push_expire(bigint, text, text) to service_role;

commit;
