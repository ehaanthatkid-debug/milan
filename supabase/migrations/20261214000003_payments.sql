-- Milan, part 3: payments through Stripe Connect (test mode until an adult-owned
-- account goes live). Buyers pay the price plus Milan's 6% service fee; the price
-- goes to the seller's connected account and the fee stays with Milan.
--
-- Orders, tickets, payout accounts, and refunds are written only by the server
-- (with the secret key), mostly from Stripe's webhooks, which are the source of
-- truth for what's paid and refunded. People can read their own records.

create type public.order_kind as enum ('ticket', 'booking', 'closet');
create type public.order_status as enum ('pending', 'paid', 'partially_refunded', 'refunded', 'expired', 'failed');
create type public.ticketing as enum ('listing', 'milan');
create type public.ticket_status as enum ('valid', 'refunded', 'used');

-- ---------------------------------------------------------------------------
-- Payout accounts (Stripe Connect Express) and saved Stripe customers
-- ---------------------------------------------------------------------------

create table public.payout_accounts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_account_id text not null unique,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payout_accounts enable row level security;
create policy "People see their own payout account; admins see all" on public.payout_accounts for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_admin()));
revoke all on public.payout_accounts from anon, authenticated;
grant select on public.payout_accounts to authenticated;

create table public.stripe_customers (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);
alter table public.stripe_customers enable row level security;
revoke all on public.stripe_customers from anon, authenticated;

-- Whether someone can receive money: they finished Stripe's onboarding and can take card payments.
create function private.can_receive_payments(person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.charges_enabled from public.payout_accounts p where p.profile_id = person), false);
$$;
revoke all on function private.can_receive_payments(uuid) from public;
grant execute on function private.can_receive_payments(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tickets for events organizers sell through Milan
-- ---------------------------------------------------------------------------

alter table public.events add column ticketing public.ticketing not null default 'listing';
grant insert (ticketing), update (ticketing) on public.events to authenticated;

create table public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '' check (char_length(description) <= 200),
  price_cents integer not null check (price_cents between 100 and 100000),
  capacity integer not null check (capacity between 1 and 10000),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index ticket_types_event_idx on public.ticket_types (event_id, sort_order);

alter table public.ticket_types enable row level security;

-- Visible wherever the event is (the events policy applies inside the subquery).
create policy "Ticket types follow their event's visibility" on public.ticket_types for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "Organizers add ticket types to their events" on public.ticket_types for insert to authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())) and (select private.can_organize()));
create policy "Organizers edit their ticket types" on public.ticket_types for update to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())))
  with check (exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid())));

revoke all on public.ticket_types from anon, authenticated;
grant select on public.ticket_types to anon, authenticated;
grant insert (event_id, name, description, price_cents, capacity, sort_order, active) on public.ticket_types to authenticated;
grant update (name, description, price_cents, capacity, sort_order, active) on public.ticket_types to authenticated;
grant delete on public.ticket_types to authenticated;

-- ---------------------------------------------------------------------------
-- Orders: one per checkout
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  kind public.order_kind not null,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  buyer_name text not null default '', -- so sellers can see who bought (for the door list) without reading profiles
  seller_id uuid not null references public.profiles (id) on delete restrict,
  event_id uuid references public.events (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  closet_order_id uuid, -- linked to the Festive Closet in part 4
  description text not null check (char_length(description) <= 300),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  fee_cents integer not null check (fee_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  refunded_cents integer not null default 0 check (refunded_cents >= 0),
  currency text not null default 'usd',
  status public.order_status not null default 'pending',
  stripe_account_id text not null,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  expires_at timestamptz,
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  check (total_cents = subtotal_cents + fee_cents)
);

create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);
create index orders_event_idx on public.orders (event_id);
create index orders_booking_idx on public.orders (booking_id);

alter table public.orders enable row level security;
create policy "Buyers, sellers, and admins see an order" on public.orders for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()) or (select private.is_admin()));
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

create table public.order_lines (
  order_id uuid not null references public.orders (id) on delete cascade,
  ticket_type_id uuid not null references public.ticket_types (id) on delete restrict,
  name text not null,
  quantity integer not null check (quantity between 1 and 20),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  primary key (order_id, ticket_type_id)
);
create index order_lines_ticket_type_idx on public.order_lines (ticket_type_id);

alter table public.order_lines enable row level security;
create policy "Order lines follow their order" on public.order_lines for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
revoke all on public.order_lines from anon, authenticated;
grant select on public.order_lines to authenticated;

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  ticket_type_id uuid not null references public.ticket_types (id) on delete restrict,
  holder_id uuid not null references public.profiles (id) on delete cascade,
  code text not null unique,
  status public.ticket_status not null default 'valid',
  created_at timestamptz not null default now()
);
create index tickets_order_idx on public.tickets (order_id);
create index tickets_event_idx on public.tickets (event_id);
create index tickets_holder_idx on public.tickets (holder_id);
create index tickets_ticket_type_idx on public.tickets (ticket_type_id);

alter table public.tickets enable row level security;
create policy "Holders, the event's organizer, and admins see tickets" on public.tickets for select to authenticated
  using (
    holder_id = (select auth.uid())
    or exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid()))
    or (select private.is_admin())
  );
revoke all on public.tickets from anon, authenticated;
grant select on public.tickets to authenticated;

-- Ticket types that have sold can be hidden (active = false) but not deleted.
create policy "Organizers remove unsold ticket types" on public.ticket_types for delete to authenticated
  using (
    exists (select 1 from public.events e where e.id = event_id and e.organizer_id = (select auth.uid()))
    and not exists (select 1 from public.tickets t where t.ticket_type_id = ticket_types.id)
  );


create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  stripe_refund_id text unique,
  amount_cents integer not null check (amount_cents > 0),
  reason text not null default '' check (char_length(reason) <= 300),
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index refunds_order_idx on public.refunds (order_id);
create index refunds_requested_by_idx on public.refunds (requested_by);

alter table public.refunds enable row level security;
create policy "Refunds follow their order" on public.refunds for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
revoke all on public.refunds from anon, authenticated;
grant select on public.refunds to authenticated;

-- Every Stripe webhook we've handled, so a retried delivery is processed once.
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;

-- How many tickets of each type are left: capacity minus paid tickets and
-- checkouts still in progress (an unpaid checkout holds its tickets for 30 minutes).
create function public.ticket_availability(target_event uuid)
returns table (ticket_type_id uuid, capacity integer, sold bigint, held bigint, remaining bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.capacity,
         (select count(*) from public.tickets k where k.ticket_type_id = t.id and k.status <> 'refunded'),
         coalesce((select sum(l.quantity) from public.order_lines l join public.orders o on o.id = l.order_id
                   where l.ticket_type_id = t.id and o.status = 'pending' and o.expires_at > now()), 0),
         greatest(t.capacity
           - (select count(*) from public.tickets k where k.ticket_type_id = t.id and k.status <> 'refunded')
           - coalesce((select sum(l.quantity) from public.order_lines l join public.orders o on o.id = l.order_id
                       where l.ticket_type_id = t.id and o.status = 'pending' and o.expires_at > now()), 0), 0)
  from public.ticket_types t
  join public.events e on e.id = t.event_id
  where t.event_id = target_event and e.status in ('approved', 'cancelled');
$$;

revoke all on function public.ticket_availability(uuid) from public;
grant execute on function public.ticket_availability(uuid) to anon, authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
