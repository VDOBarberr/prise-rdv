-- Exécuter après avoir ajouté les secrets Supabase Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets
    where name in ('booking_push_project_url', 'booking_push_secret')) <> 2 then
    raise exception 'Créez les deux secrets Vault avant de planifier booking-push';
  end if;
end
$$;

select cron.schedule('booking-push-minute', '* * * * *', $push$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets
      where name = 'booking_push_project_url'), '/') || '/functions/v1/booking-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-booking-push-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'booking_push_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
  where exists (
    select 1 from booking_push.deliveries d join booking_push.events e on e.id = d.event_id
    where d.attempted_at is null and e.created_at >= now() - interval '15 minutes'
  );
$push$);

select cron.schedule('booking-push-cleanup', '17 * * * *', $cleanup$
  delete from booking_push.events where created_at < now() - interval '24 hours';
$cleanup$);
