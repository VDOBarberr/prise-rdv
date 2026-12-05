begin;

drop policy "Allow select appointments" on public.appointments;
drop policy "Allow update appointments" on public.appointments;
drop policy "Allow delete appointments" on public.appointments;
drop policy "Allow public reservations" on public.appointments;

create policy booking_staff_reads on public.appointments for select to authenticated
  using ((select public.is_booking_staff()));
create policy booking_staff_updates on public.appointments for update to authenticated
  using ((select public.is_booking_staff())) with check ((select public.is_booking_staff()));
create policy booking_staff_deletes on public.appointments for delete to authenticated
  using ((select public.is_booking_staff()));
create policy booking_client_insert on public.appointments for insert to anon, authenticated
  with check (status = 'Confirmé' and nullif(btrim(name), '') is not null and nullif(btrim(email), '') is not null);
create policy booking_staff_insert on public.appointments for insert to authenticated
  with check ((select public.is_booking_staff()) and status = 'Confirmé');

drop policy "Allow insert" on public.availability;
drop policy "Allow update" on public.availability;
drop policy "Allow delete" on public.availability;
create policy booking_staff_opens on public.availability for insert to authenticated
  with check ((select public.is_booking_staff()));
create policy booking_staff_updates on public.availability for update to authenticated
  using ((select public.is_booking_staff())) with check ((select public.is_booking_staff()));
create policy booking_staff_closes on public.availability for delete to authenticated
  using ((select public.is_booking_staff()));

revoke select, update, delete on public.appointments from anon;
revoke insert, update, delete on public.availability from anon;

commit;
