begin;
create schema customer_loyalty;
revoke all on schema customer_loyalty from public, anon, authenticated;

create table customer_loyalty.program (
  id boolean primary key default true check(id),
  goal integer not null check(goal between 2 and 20),
  reward text not null check(char_length(btrim(reward)) between 1 and 80)
);
insert into customer_loyalty.program values(true, 6, 'Une coupe offerte');

create table customer_loyalty.cards (
  email text primary key,
  balance integer not null default 0 check(balance >= 0),
  redeemed integer not null default 0
);
create table customer_loyalty.stamps (
  appointment_id bigint primary key,
  email text not null
);
create table customer_loyalty.otp_requests (
  email text not null, created_at timestamptz not null default clock_timestamp()
);
create index on customer_loyalty.otp_requests(created_at);
create table customer_loyalty.devices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  last_test_at timestamptz
);
create index on customer_loyalty.devices(email);
create table customer_loyalty.deliveries (
  id bigint generated always as identity primary key,
  device_id bigint not null references customer_loyalty.devices(id) on delete cascade,
  kind text not null check(kind in ('reminder','stamp','reward','test')),
  event_key text not null,
  created_at timestamptz not null default now(),
  attempted_at timestamptz,
  appointment_id bigint,
  unique(device_id,kind,event_key)
);
create index on customer_loyalty.deliveries(id) where attempted_at is null;
create index on customer_loyalty.deliveries(created_at);

create function customer_loyalty.current_email() returns text
language sql stable set search_path = '' as $$
  select lower(btrim(u.email)) from auth.users u
  where u.id=auth.uid() and u.email_confirmed_at is not null
$$;

create function public.loyalty_allow_otp(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email));
begin
 if v_email is null or char_length(v_email)>254 or not exists(
   select 1 from public.appointments a where lower(btrim(a.email))=v_email
 ) or exists(select 1 from auth.users u join booking_admin.staff s on s.user_id=u.id where lower(btrim(u.email))=v_email)
 then return false; end if;
 perform pg_advisory_xact_lock(34934021);
 delete from customer_loyalty.otp_requests where created_at < clock_timestamp()-interval '1 day';
 if (select count(*) from customer_loyalty.otp_requests) >= 60
   or (select count(*) from customer_loyalty.otp_requests where email=v_email)>=4
   or exists(select 1 from customer_loyalty.otp_requests where email=v_email and created_at > clock_timestamp()-interval '90 seconds')
 then return false; end if;
 insert into customer_loyalty.otp_requests(email) values(v_email);
 return true;
end;
$$;

create function public.loyalty_account() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_email text:=customer_loyalty.current_email();
begin
 if v_email is null then raise insufficient_privilege; end if;
 return jsonb_build_object(
   'goal',(select goal from customer_loyalty.program),
   'reward',(select reward from customer_loyalty.program),
   'balance',coalesce((select balance from customer_loyalty.cards where email=v_email),0),
   'redeemed',coalesce((select redeemed from customer_loyalty.cards where email=v_email),0),
   'appointments',coalesce((select jsonb_agg(to_jsonb(a) order by a.date desc,a.time desc)
      from (select id,service,date,time,status,duration_minutes from public.appointments
            where lower(btrim(email))=v_email order by date desc,time desc limit 100) a),'[]'::jsonb)
 );
end;
$$;

create function customer_loyalty.notify_email(p_email text,p_kind text,p_key text)
returns void language sql set search_path = '' as $$
 insert into customer_loyalty.deliveries(device_id,kind,event_key)
 select d.id,p_kind,p_key from customer_loyalty.devices d
 join auth.users u on u.id=d.user_id and lower(btrim(u.email))=d.email and u.email_confirmed_at is not null
 where d.email=p_email order by d.id for key share of d
 on conflict do nothing
$$;

create function customer_loyalty.credit_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_email text:=nullif(lower(btrim(new.email)),''); v_balance integer; v_goal integer;
begin
 if new.status is distinct from 'Effectué' or v_email is null then return new; end if;
 if tg_op='UPDATE' and old.status is not distinct from new.status then return new; end if;
 insert into customer_loyalty.stamps(appointment_id,email) values(new.id,v_email) on conflict do nothing;
 if not found then return new; end if;
 select goal into v_goal from customer_loyalty.program where id for share;
 insert into customer_loyalty.cards as c(email,balance) values(v_email,1)
 on conflict (email) do update set balance=c.balance+1 returning balance into v_balance;
 perform customer_loyalty.notify_email(v_email,'stamp',new.id::text);
 if v_balance=v_goal then perform customer_loyalty.notify_email(v_email,'reward','appointment:'||new.id::text); end if;
 return new;
end;
$$;
create trigger loyalty_credit_appointment after insert or update of status on public.appointments
for each row execute function customer_loyalty.credit_appointment();

create function public.loyalty_admin(p_action text,p_email text default null,p_goal integer default null,p_reward text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text:=lower(btrim(p_email)); v_goal integer; v_balance integer;
begin
 if not public.is_booking_staff() then raise insufficient_privilege; end if;
 if p_action='program' then
   update customer_loyalty.program set goal=p_goal,reward=btrim(p_reward) where id;
 elsif p_action in ('add','remove','redeem') then
   if not exists(select 1 from public.appointments where lower(btrim(email))=v_email) then raise invalid_parameter_value; end if;
   select goal into v_goal from customer_loyalty.program where id for share;
   insert into customer_loyalty.cards(email) values(v_email) on conflict do nothing;
   select balance into v_balance from customer_loyalty.cards where email=v_email for update;
   if p_action='add' then
      update customer_loyalty.cards set balance=balance+1 where email=v_email;
      perform customer_loyalty.notify_email(v_email,'stamp','manual:'||gen_random_uuid()::text);
      if v_balance+1=v_goal then perform customer_loyalty.notify_email(v_email,'reward','manual:'||gen_random_uuid()::text); end if;
   elsif p_action='remove' and v_balance>0 then
      update customer_loyalty.cards set balance=balance-1 where email=v_email;
   elsif p_action='redeem' and v_balance>=v_goal then
      update customer_loyalty.cards set balance=balance-v_goal,redeemed=redeemed+1 where email=v_email;
   else raise invalid_parameter_value;
   end if;
 elsif p_action<>'list' or p_action is null then raise invalid_parameter_value;
 end if;
 return jsonb_build_object('goal',(select goal from customer_loyalty.program),'reward',(select reward from customer_loyalty.program),
   'cards',coalesce((select jsonb_agg(to_jsonb(c) order by c.name,c.email) from (
     select a.email,a.name,coalesce(l.balance,0) as balance,coalesce(l.redeemed,0) as redeemed
     from (select distinct on (lower(btrim(email))) lower(btrim(email)) as email,name
           from public.appointments where nullif(btrim(email),'') is not null order by lower(btrim(email)),date desc,id desc) a
     left join customer_loyalty.cards l using(email)
   ) c),'[]'::jsonb));
end;
$$;

create function public.loyalty_push_device(p_action text,p_endpoint text,p_p256dh text default null,p_auth text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_email text:=customer_loyalty.current_email(); v_user uuid:=auth.uid(); v_device bigint;
begin
 if v_email is null then raise insufficient_privilege; end if;
 if p_action='enable' then
   if p_endpoint is null or length(p_endpoint)>2048
     or p_endpoint !~ '^https://(([a-z0-9-]+[.])*push[.]apple[.]com|fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])+notify[.]windows[.]com)/[^[:space:]#]+$'
     or p_p256dh is null or p_p256dh !~ '^B[A-Za-z0-9_-]{86}$'
     or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise invalid_parameter_value; end if;
   insert into customer_loyalty.devices as d(user_id,email,endpoint,p256dh,auth_key)
   values(v_user,v_email,p_endpoint,p_p256dh,p_auth)
   on conflict(endpoint) do update set email=excluded.email,p256dh=excluded.p256dh,auth_key=excluded.auth_key
   where d.user_id=v_user returning id into v_device;
   return v_device is not null;
 elsif p_action='status' then
   return exists(select 1 from customer_loyalty.devices where endpoint=p_endpoint and user_id=v_user and email=v_email);
 elsif p_action='disable' then
   delete from customer_loyalty.devices where endpoint=p_endpoint and user_id=v_user;
   return found;
 elsif p_action='test' then
   update customer_loyalty.devices set last_test_at=clock_timestamp()
   where endpoint=p_endpoint and user_id=v_user and email=v_email
     and (last_test_at is null or last_test_at<clock_timestamp()-interval '1 minute') returning id into v_device;
   if v_device is null then return false; end if;
   insert into customer_loyalty.deliveries(device_id,kind,event_key) values(v_device,'test',gen_random_uuid()::text);
   return true;
 end if;
 raise invalid_parameter_value;
end;
$$;

create function customer_loyalty.schedule_reminders() returns void
language sql set search_path = '' as $$
 insert into customer_loyalty.deliveries(device_id,kind,event_key,appointment_id)
 select d.id,'reminder',a.id::text||':'||a.date::text||':'||a.time,a.id
 from public.appointments a
 join customer_loyalty.devices d on d.email=lower(btrim(a.email))
 where a.date between (now() at time zone 'Europe/Paris')::date and (now() at time zone 'Europe/Paris')::date+1
 and coalesce(a.status,'Confirmé')='Confirmé'
 and (public.booking_local_start(a.date,a.time) at time zone 'Europe/Paris') between now()+interval '54 minutes' and now()+interval '1 hour'
 order by d.id for key share of d
 on conflict do nothing
$$;

create function public.loyalty_push_claim()
returns table(event_id text,device_id text,endpoint text,p256dh text,auth_key text,kind text,client_name text,service text,booking_date date,booking_time text)
language sql security definer set search_path = '' as $$
 with batch as (
  select q.id from customer_loyalty.deliveries q
  where q.attempted_at is null and q.created_at>=now()-interval '15 minutes'
  order by q.id limit 30 for update of q skip locked
 ), claimed as (
  update customer_loyalty.deliveries q set attempted_at=clock_timestamp()
  from batch b where q.id=b.id returning q.*
 )
 select q.id::text,d.id::text,d.endpoint,d.p256dh,d.auth_key,q.kind,null::text,null::text,null::date,null::text
 from claimed q join customer_loyalty.devices d on d.id=q.device_id
 join auth.users u on u.id=d.user_id and lower(btrim(u.email))=d.email and u.email_confirmed_at is not null
 where q.kind<>'reminder' or exists(
   select 1 from public.appointments a where a.id=q.appointment_id and lower(btrim(a.email))=d.email
    and coalesce(a.status,'Confirmé')='Confirmé'
    and q.event_key=a.id::text||':'||a.date::text||':'||a.time
    and (public.booking_local_start(a.date,a.time) at time zone 'Europe/Paris')>now()
 )
$$;

create function public.loyalty_push_expire(p_device_id bigint,p_endpoint text,p_auth text)
returns void language sql security definer set search_path = '' as $$
 delete from customer_loyalty.devices where id=p_device_id and endpoint=p_endpoint and auth_key=p_auth
$$;

revoke all on function public.loyalty_account(),public.loyalty_admin(text,text,integer,text),
 public.loyalty_push_device(text,text,text,text),public.loyalty_allow_otp(text),public.loyalty_push_claim(),
 public.loyalty_push_expire(bigint,text,text) from public,anon,authenticated,service_role;
grant execute on function public.loyalty_account(),public.loyalty_admin(text,text,integer,text),
 public.loyalty_push_device(text,text,text,text) to authenticated;
grant execute on function public.loyalty_allow_otp(text),public.loyalty_push_claim(),
 public.loyalty_push_expire(bigint,text,text) to service_role;
commit;
