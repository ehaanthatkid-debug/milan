-- Milan, part 5: the contact form inbox and a log of transactional emails.
-- Milan only emails people who have an account, about their own activity
-- (sign-up, bookings, payments, receipts, reminders). No marketing.

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  topic text not null default 'general' check (topic in ('general', 'listing', 'payment', 'safety', 'privacy')),
  message text not null check (char_length(message) between 10 and 3000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
create index contact_messages_created_idx on public.contact_messages (created_at desc);
create index contact_messages_user_idx on public.contact_messages (user_id);

alter table public.contact_messages enable row level security;
create policy "Anyone can send a message" on public.contact_messages for insert to anon, authenticated
  with check (handled = false and (user_id is null or user_id = (select auth.uid())));
create policy "Admins read messages" on public.contact_messages for select to authenticated using ((select private.is_admin()));
create policy "Admins mark messages handled" on public.contact_messages for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

revoke all on public.contact_messages from anon, authenticated;
grant insert (name, email, topic, message) on public.contact_messages to anon, authenticated;
grant select on public.contact_messages to authenticated;
grant update (handled) on public.contact_messages to authenticated;

create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  to_user_id uuid references public.profiles (id) on delete set null,
  template text not null,
  -- What the email is about (an order, booking, event...), so a reminder is never sent twice.
  related_id text,
  subject text not null,
  status text not null check (status in ('sent', 'skipped', 'failed')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);
create index email_log_created_idx on public.email_log (created_at desc);
create index email_log_user_idx on public.email_log (to_user_id);
create unique index email_log_once on public.email_log (template, related_id, to_user_id) where related_id is not null and status <> 'failed';

alter table public.email_log enable row level security;
create policy "Admins read the email log" on public.email_log for select to authenticated using ((select private.is_admin()));
revoke all on public.email_log from anon, authenticated;
grant select on public.email_log to authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
