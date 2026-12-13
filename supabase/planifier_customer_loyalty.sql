-- Installer après le déploiement de booking-push.
select cron.schedule('loyalty-push-minute', '* * * * *', $push$
  select customer_loyalty.schedule_reminders();
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets
      where name='booking_push_project_url'),'/') || '/functions/v1/booking-push?audience=client',
    headers := jsonb_build_object('Content-Type','application/json',
      'x-booking-push-secret',(select decrypted_secret from vault.decrypted_secrets where name='booking_push_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
  where exists(select 1 from customer_loyalty.deliveries
    where attempted_at is null and created_at >= now()-interval '15 minutes');
$push$);
select cron.schedule('loyalty-push-cleanup', '23 * * * *', $cleanup$
  delete from customer_loyalty.deliveries where created_at<now()-interval '2 days';
  delete from customer_loyalty.otp_requests where created_at<now()-interval '1 day';
$cleanup$);
