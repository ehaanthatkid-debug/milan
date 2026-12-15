-- Milan, part 2: vendors, their services and availability, booking requests,
-- and reviews from completed bookings.
--
-- There is no messaging between people: a booking request carries one note from
-- the customer, and the vendor's answer carries one note back.

create type public.vendor_category as enum ('catering', 'dj', 'dhol', 'mehndi', 'makeup', 'decorator', 'photographer', 'planner', 'boutique');
create type public.review_status as enum ('pending', 'approved', 'rejected', 'removed');
create type public.price_unit as enum ('event', 'hour', 'person', 'day');
create type public.booking_status as enum ('requested', 'accepted', 'declined', 'cancelled', 'paid', 'completed', 'refunded');

-- ---------------------------------------------------------------------------
-- Vendors: anyone can apply; an admin approves before the profile is public
-- ---------------------------------------------------------------------------

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,
  slug text not null unique default '', -- set by the insert trigger
  business_name text not null check (char_length(business_name) between 2 and 100),
  category public.vendor_category not null,
  tagline text not null default '' check (char_length(tagline) <= 140),
  description text not null default '' check (char_length(description) <= 3000),
  base_city text not null check (char_length(base_city) between 2 and 60),
  service_areas text[] not null default '{}' check (cardinality(service_areas) <= 20),
  instagram_url text check (instagram_url is null or (instagram_url ~* '^https://(www\.)?instagram\.com/[A-Za-z0-9._]+/?$')),
  website_url text check (website_url is null or (website_url ~* '^https?://' and char_length(website_url) <= 300)),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 8),
  status public.review_status not null default 'pending',
  review_note text check (char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

create index vendors_status_idx on public.vendors (status, category);
create index vendors_reviewed_by_idx on public.vendors (reviewed_by);

create function private.owns_vendor(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.vendors v where v.id = target and v.owner_id = (select auth.uid()));
$$;

create function private.vendor_is_public(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.vendors v where v.id = target and v.status = 'approved');
$$;

revoke all on function private.owns_vendor(uuid) from public;
revoke all on function private.vendor_is_public(uuid) from public;
grant execute on function private.owns_vendor(uuid) to anon, authenticated, service_role;
grant execute on function private.vendor_is_public(uuid) to anon, authenticated, service_role;

create function private.vendors_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.slug := private.slugify(new.business_name, new.id);
    new.status := 'pending';
    return new;
  end if;
  new.updated_at := now();
  -- Owner edits to the public profile go back to review; services and dates don't.
  if (select auth.uid()) is not null and not private.is_admin() then
    if old.status = 'removed' then
      raise exception 'This profile was removed by Milan and can''t be edited' using errcode = '42501';
    end if;
    new.status := 'pending';
    new.review_note := null;
  end if;
  return new;
end;
$$;

create trigger vendors_before_write
  before insert or update on public.vendors
  for each row execute function private.vendors_before_write();

alter table public.vendors enable row level security;

create policy "Approved vendors are public; owners and admins see their own"
  on public.vendors for select to anon, authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or (select private.is_admin()));

create policy "People apply as themselves, once"
  on public.vendors for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Owners edit their own profile"
  on public.vendors for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.vendors from anon, authenticated;
grant select on public.vendors to anon, authenticated;
grant insert (business_name, category, tagline, description, base_city, service_areas, instagram_url, website_url, photo_paths)
  on public.vendors to authenticated;
grant update (business_name, category, tagline, description, base_city, service_areas, instagram_url, website_url, photo_paths)
  on public.vendors to authenticated;

create function public.review_vendor(target_vendor uuid, new_status public.review_status, reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  if not private.is_admin() then
    raise exception 'Only admins can review vendors' using errcode = '42501';
  end if;
  if new_status = 'pending' then
    raise exception 'Choose approved, rejected, or removed' using errcode = '22023';
  end if;
  update public.vendors
  set status = new_status,
      review_note = case when new_status = 'approved' then null else left(nullif(trim(reason), ''), 500) end,
      reviewed_at = now(),
      reviewed_by = (select auth.uid())
  where id = target_vendor
  returning owner_id into owner;
  if not found then
    raise exception 'Vendor not found' using errcode = 'P0002';
  end if;
  if new_status = 'approved' then
    update public.profiles set role = 'vendor' where id = owner and role = 'customer';
  end if;
end;
$$;

revoke all on function public.review_vendor(uuid, public.review_status, text) from public, anon;
grant execute on function public.review_vendor(uuid, public.review_status, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Services with prices, and dates the vendor isn't available
-- ---------------------------------------------------------------------------

create table public.vendor_services (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 500),
  price_cents integer not null check (price_cents between 0 and 10000000),
  unit public.price_unit not null default 'event',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index vendor_services_vendor_idx on public.vendor_services (vendor_id, sort_order);

create table public.vendor_blocked_dates (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  day date not null,
  primary key (vendor_id, day)
);

alter table public.vendor_services enable row level security;
alter table public.vendor_blocked_dates enable row level security;

create policy "Services of approved vendors are public; owners and admins see their own"
  on public.vendor_services for select to anon, authenticated
  using ((select private.vendor_is_public(vendor_id)) or (select private.owns_vendor(vendor_id)) or (select private.is_admin()));
create policy "Owners add services" on public.vendor_services for insert to authenticated
  with check ((select private.owns_vendor(vendor_id)));
create policy "Owners edit services" on public.vendor_services for update to authenticated
  using ((select private.owns_vendor(vendor_id))) with check ((select private.owns_vendor(vendor_id)));
create policy "Owners remove services" on public.vendor_services for delete to authenticated
  using ((select private.owns_vendor(vendor_id)));

create policy "Availability of approved vendors is public; owners see their own"
  on public.vendor_blocked_dates for select to anon, authenticated
  using ((select private.vendor_is_public(vendor_id)) or (select private.owns_vendor(vendor_id)) or (select private.is_admin()));
create policy "Owners block dates" on public.vendor_blocked_dates for insert to authenticated
  with check ((select private.owns_vendor(vendor_id)));
create policy "Owners unblock dates" on public.vendor_blocked_dates for delete to authenticated
  using ((select private.owns_vendor(vendor_id)));

revoke all on public.vendor_services, public.vendor_blocked_dates from anon, authenticated;
grant select on public.vendor_services, public.vendor_blocked_dates to anon, authenticated;
grant insert (vendor_id, name, description, price_cents, unit, sort_order) on public.vendor_services to authenticated;
grant update (name, description, price_cents, unit, sort_order) on public.vendor_services to authenticated;
grant delete on public.vendor_services to authenticated;
grant insert, delete on public.vendor_blocked_dates to authenticated;

-- ---------------------------------------------------------------------------
-- Booking requests: the customer asks, the vendor accepts or declines
-- ---------------------------------------------------------------------------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  service_id uuid references public.vendor_services (id) on delete set null,
  service_name text not null default '', -- copied from the service by the insert trigger
  service_unit public.price_unit not null default 'event',
  customer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  customer_name text not null default '', -- copied from the customer's profile by the insert trigger
  event_date date not null,
  start_time time,
  -- Hours, guests, or days, depending on how the service is priced.
  quantity numeric(8, 2) not null default 1 check (quantity > 0 and quantity <= 10000),
  guests integer check (guests between 1 and 5000),
  event_city text not null check (char_length(event_city) between 2 and 60),
  -- Only the customer and the vendor can see the address.
  event_address text check (char_length(event_address) <= 200),
  customer_note text not null default '' check (char_length(customer_note) <= 1000),
  vendor_note text check (char_length(vendor_note) <= 1000),
  -- The booking amount, before Milan's service fee. Set from the service price; the vendor can adjust it when accepting.
  price_cents integer not null default 0 check (price_cents between 0 and 10000000),
  status public.booking_status not null default 'requested',
  cancel_reason text check (char_length(cancel_reason) <= 500),
  cancelled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz
);

create index bookings_vendor_idx on public.bookings (vendor_id, event_date);
create index bookings_customer_idx on public.bookings (customer_id, event_date);
create index bookings_service_idx on public.bookings (service_id);
create index bookings_cancelled_by_idx on public.bookings (cancelled_by);

create function private.bookings_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  svc public.vendor_services;
  vendor public.vendors;
begin
  select * into vendor from public.vendors where id = new.vendor_id;
  if vendor.id is null or vendor.status <> 'approved' then
    raise exception 'This vendor isn''t taking bookings' using errcode = '23514';
  end if;
  if vendor.owner_id = new.customer_id then
    raise exception 'You can''t book your own business' using errcode = '23514';
  end if;
  if new.event_date < private.seattle_today() then
    raise exception 'Pick a date that hasn''t passed' using errcode = '23514';
  end if;
  if exists (select 1 from public.vendor_blocked_dates d where d.vendor_id = new.vendor_id and d.day = new.event_date) then
    raise exception 'The vendor isn''t available that day' using errcode = '23514';
  end if;
  if new.service_id is not null then
    select * into svc from public.vendor_services where id = new.service_id and vendor_id = new.vendor_id;
    if svc.id is null then
      raise exception 'Pick one of this vendor''s services' using errcode = '23514';
    end if;
    new.service_name := svc.name;
    new.service_unit := svc.unit;
    new.price_cents := round(svc.price_cents * case when svc.unit = 'event' then 1 else new.quantity end);
  else
    new.service_name := 'Custom request';
    new.price_cents := 0;
  end if;
  select coalesce(nullif(display_name, ''), 'Customer') into new.customer_name from public.profiles where id = new.customer_id;
  new.status := 'requested';
  return new;
end;
$$;

create trigger bookings_before_insert
  before insert on public.bookings
  for each row execute function private.bookings_before_insert();

alter table public.bookings enable row level security;

create policy "Customers, the vendor, and admins see a booking"
  on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.owns_vendor(vendor_id)) or (select private.is_admin()));

create policy "Customers request bookings as themselves"
  on public.bookings for insert to authenticated
  with check (customer_id = (select auth.uid()));

-- No direct updates: every change goes through the functions below (or the server for payments).
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;
grant insert (vendor_id, service_id, event_date, start_time, quantity, guests, event_city, event_address, customer_note)
  on public.bookings to authenticated;

create function public.respond_to_booking(
  target_booking uuid,
  accept boolean,
  note text default null,
  final_price_cents integer default null,
  block_date boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = target_booking for update;
  if b.id is null or not private.owns_vendor(b.vendor_id) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if b.status <> 'requested' then
    raise exception 'This request was already answered' using errcode = '22023';
  end if;
  if accept and final_price_cents is not null and (final_price_cents < 0 or final_price_cents > 10000000) then
    raise exception 'Enter a price between $0 and $100,000' using errcode = '22023';
  end if;
  update public.bookings
  set status = case when accept then 'accepted' else 'declined' end::public.booking_status,
      vendor_note = left(nullif(trim(note), ''), 1000),
      price_cents = case when accept and final_price_cents is not null then final_price_cents else price_cents end,
      responded_at = now()
  where id = target_booking;
  if accept and block_date then
    insert into public.vendor_blocked_dates (vendor_id, day) values (b.vendor_id, b.event_date) on conflict do nothing;
  end if;
end;
$$;

-- Cancelling before payment. Paid bookings are cancelled by the server, which refunds through Stripe first.
create function public.cancel_booking(target_booking uuid, reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = target_booking for update;
  if b.id is null or not (b.customer_id = (select auth.uid()) or private.owns_vendor(b.vendor_id) or private.is_admin()) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if b.status not in ('requested', 'accepted') then
    raise exception 'Only unpaid requests can be cancelled here' using errcode = '22023';
  end if;
  update public.bookings
  set status = 'cancelled', cancel_reason = left(nullif(trim(reason), ''), 500), cancelled_by = (select auth.uid()), cancelled_at = now()
  where id = target_booking;
end;
$$;

-- The vendor marks the job done on or after the event day; that's what unlocks a review.
create function public.complete_booking(target_booking uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = target_booking for update;
  if b.id is null or not (private.owns_vendor(b.vendor_id) or private.is_admin()) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if b.status not in ('accepted', 'paid') then
    raise exception 'Only accepted or paid bookings can be completed' using errcode = '22023';
  end if;
  if b.event_date > private.seattle_today() then
    raise exception 'You can mark it completed on or after the event day' using errcode = '22023';
  end if;
  update public.bookings set status = 'completed', completed_at = now() where id = target_booking;
end;
$$;

-- Once a vendor accepts, the customer and vendor can see each other's email to confirm details
-- (there's no chat on Milan). Before that, neither side sees the other's email.
create function public.booking_contacts(target_booking uuid)
returns table (customer_name text, customer_email text, vendor_name text, vendor_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.customer_name, c.email, v.business_name, o.email
  from public.bookings b
  join public.vendors v on v.id = b.vendor_id
  join public.profiles c on c.id = b.customer_id
  join public.profiles o on o.id = v.owner_id
  where b.id = target_booking
    and b.status in ('accepted', 'paid', 'completed')
    and (b.customer_id = (select auth.uid()) or v.owner_id = (select auth.uid()) or private.is_admin());
$$;

revoke all on function public.booking_contacts(uuid) from public, anon;
grant execute on function public.booking_contacts(uuid) to authenticated;
revoke all on function public.respond_to_booking(uuid, boolean, text, integer, boolean) from public, anon;
revoke all on function public.cancel_booking(uuid, text) from public, anon;
revoke all on function public.complete_booking(uuid) from public, anon;
grant execute on function public.respond_to_booking(uuid, boolean, text, integer, boolean) to authenticated;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
grant execute on function public.complete_booking(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reviews: only from the customer of a completed booking, one per booking
-- ---------------------------------------------------------------------------

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  author_name text not null default '', -- "Priya S.", copied by the insert trigger; profiles stay private
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 2000),
  status public.review_status not null default 'approved',
  created_at timestamptz not null default now()
);

create index reviews_vendor_idx on public.reviews (vendor_id, created_at desc);
create index reviews_author_idx on public.reviews (author_id);

create function private.reviews_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  full_name text;
begin
  select display_name into full_name from public.profiles where id = new.author_id;
  new.author_name := coalesce(nullif(
    trim(split_part(full_name, ' ', 1) || coalesce(' ' || nullif(left(split_part(full_name, ' ', 2), 1), '') || '.', '')),
  ''), 'Verified customer');
  new.status := 'approved';
  return new;
end;
$$;

create trigger reviews_before_insert
  before insert on public.reviews
  for each row execute function private.reviews_before_insert();

alter table public.reviews enable row level security;

create policy "Reviews of approved vendors are public; authors and admins see their own"
  on public.reviews for select to anon, authenticated
  using (
    (status = 'approved' and (select private.vendor_is_public(vendor_id)))
    or author_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy "Only the customer of a completed booking can review it"
  on public.reviews for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.customer_id = (select auth.uid()) and b.vendor_id = reviews.vendor_id and b.status = 'completed'
    )
  );

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant insert (booking_id, vendor_id, rating, body) on public.reviews to authenticated;

create function public.remove_review(target_review uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can remove reviews' using errcode = '42501';
  end if;
  update public.reviews set status = 'removed' where id = target_review;
  if not found then
    raise exception 'Review not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Average rating and count per vendor, from real reviews only.
create function public.vendor_ratings(vendor_ids uuid[] default null)
returns table (vendor_id uuid, average numeric, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.vendor_id, round(avg(r.rating), 1), count(*)
  from public.reviews r
  join public.vendors v on v.id = r.vendor_id
  where r.status = 'approved' and v.status = 'approved'
    and (vendor_ids is null or r.vendor_id = any (vendor_ids))
  group by r.vendor_id;
$$;

revoke all on function public.remove_review(uuid) from public, anon;
grant execute on function public.remove_review(uuid) to authenticated;
revoke all on function public.vendor_ratings(uuid[]) from public;
grant execute on function public.vendor_ratings(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Vendor photos: public to view; anyone signed in can upload into their own folder to apply
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vendor-photos', 'vendor-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "People upload vendor photos to their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'vendor-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Uploaders and admins can see their vendor photo records"
  on storage.objects for select to authenticated
  using (bucket_id = 'vendor-photos' and (owner_id = (select auth.uid())::text or (select private.is_admin())));

create policy "Uploaders and admins can delete vendor photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'vendor-photos' and (owner_id = (select auth.uid())::text or (select private.is_admin())));

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
