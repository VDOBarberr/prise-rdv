begin;

create table public.booking_staff_details (
  appointment_id bigint primary key references public.appointments(id) on delete cascade,
  private_note text check (char_length(private_note) <= 300),
  paid_amount numeric(8,2) check (paid_amount between 0 and 9999),
  paid_at timestamptz,
  arrived_at timestamptz,
  constraint booking_payment_timestamp_consistent check ((paid_amount is null) = (paid_at is null))
);
create index booking_staff_details_paid_at_idx on public.booking_staff_details (paid_at) where paid_at is not null;
alter table public.booking_staff_details enable row level security;
revoke all on public.booking_staff_details from public, anon, authenticated;
grant select, insert, update on public.booking_staff_details to authenticated;
create policy booking_staff_detail_read on public.booking_staff_details for select to authenticated
  using ((select public.is_booking_staff()));
create policy booking_staff_detail_insert on public.booking_staff_details for insert to authenticated
  with check ((select public.is_booking_staff()));
create policy booking_staff_detail_update on public.booking_staff_details for update to authenticated
  using ((select public.is_booking_staff())) with check ((select public.is_booking_staff()));

commit;
