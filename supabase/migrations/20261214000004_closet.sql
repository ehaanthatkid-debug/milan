-- Milan, part 4: the Festive Closet. People list outfits to rent or sell; an
-- admin approves each listing. Renters pick dates and pay the rental plus
-- Milan's fee; the deposit is a card hold placed at handoff and released when
-- the lender confirms the return. Orders are created and moved along only by
-- the server, because each step involves Stripe.

create extension if not exists btree_gist with schema extensions;

create type public.garment_type as enum ('lehenga', 'saree', 'sherwani', 'kurta', 'anarkali', 'kids_wear', 'other');
create type public.listing_mode as enum ('rent', 'sell', 'both');
create type public.garment_condition as enum ('new', 'like_new', 'gently_used');
create type public.closet_status as enum ('requested', 'paid', 'handed_off', 'returned', 'deposit_released', 'completed', 'cancelled', 'refunded');
create type public.deposit_status as enum ('none', 'held', 'released', 'captured', 'failed', 'expired');
create type public.handoff_method as enum ('pickup', 'shipping');

-- ---------------------------------------------------------------------------
-- Listings
-- ---------------------------------------------------------------------------

create table public.closet_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  slug text not null unique default '', -- set by the insert trigger
  title text not null check (char_length(title) between 4 and 100),
  garment_type public.garment_type not null,
  description text not null default '' check (char_length(description) <= 2000),
  size_label text not null check (char_length(size_label) between 1 and 30),
  size_notes text not null default '' check (char_length(size_notes) <= 200),
  color text not null default '' check (char_length(color) <= 40),
  condition public.garment_condition not null default 'gently_used',
  mode public.listing_mode not null,
  rent_price_cents integer check (rent_price_cents between 500 and 500000),
  -- Card holds last about 7 days, so rentals are capped at 4 days to leave time for the return.
  rental_days integer check (rental_days between 1 and 4),
  deposit_cents integer not null default 0 check (deposit_cents between 0 and 500000),
  sale_price_cents integer check (sale_price_cents between 500 and 1000000),
  city text not null check (char_length(city) between 2 and 60),
  allows_pickup boolean not null default true,
  allows_shipping boolean not null default false,
  shipping_cents integer not null default 0 check (shipping_cents between 0 and 10000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) between 1 and 8),
  sold boolean not null default false,
  status public.review_status not null default 'pending',
  review_note text check (char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  check ((mode in ('rent', 'both')) = (rent_price_cents is not null and rental_days is not null)),
  check ((mode in ('sell', 'both')) = (sale_price_cents is not null)),
  check (allows_pickup or allows_shipping)
);

create index closet_listings_status_idx on public.closet_listings (status, garment_type);
create index closet_listings_owner_idx on public.closet_listings (owner_id);
create index closet_listings_reviewed_by_idx on public.closet_listings (reviewed_by);

create function private.closet_listings_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.slug := private.slugify(new.title, new.id);
    new.status := 'pending';
    new.sold := false;
    return new;
  end if;
  new.updated_at := now();
  if (select auth.uid()) is not null and not private.is_admin() then
    if old.status = 'removed' then
      raise exception 'This listing was removed by Milan and can''t be edited' using errcode = '42501';
    end if;
    new.status := 'pending';
    new.review_note := null;
  end if;
  return new;
end;
$$;

create trigger closet_listings_before_write
  before insert or update on public.closet_listings
  for each row execute function private.closet_listings_before_write();

alter table public.closet_listings enable row level security;

create policy "Approved listings are public; owners and admins see their own"
  on public.closet_listings for select to anon, authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or (select private.is_admin()));
create policy "People list outfits as themselves"
  on public.closet_listings for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Owners edit their listings"
  on public.closet_listings for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners delete listings that were never ordered"
  on public.closet_listings for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.closet_listings from anon, authenticated;
grant select on public.closet_listings to anon, authenticated;
grant delete on public.closet_listings to authenticated;
grant insert (title, garment_type, description, size_label, size_notes, color, condition, mode, rent_price_cents, rental_days, deposit_cents,
  sale_price_cents, city, allows_pickup, allows_shipping, shipping_cents, photo_paths) on public.closet_listings to authenticated;
grant update (title, garment_type, description, size_label, size_notes, color, condition, mode, rent_price_cents, rental_days, deposit_cents,
  sale_price_cents, city, allows_pickup, allows_shipping, shipping_cents, photo_paths) on public.closet_listings to authenticated;

create function public.review_closet_listing(target_listing uuid, new_status public.review_status, reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can review listings' using errcode = '42501';
  end if;
  if new_status = 'pending' then
    raise exception 'Choose approved, rejected, or removed' using errcode = '22023';
  end if;
  update public.closet_listings
  set status = new_status,
      review_note = case when new_status = 'approved' then null else left(nullif(trim(reason), ''), 500) end,
      reviewed_at = now(),
      reviewed_by = (select auth.uid())
  where id = target_listing;
  if not found then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.review_closet_listing(uuid, public.review_status, text) from public, anon;
grant execute on function public.review_closet_listing(uuid, public.review_status, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Orders: rentals and purchases (written by the server only)
-- ---------------------------------------------------------------------------

create table public.closet_orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.closet_listings (id) on delete restrict,
  listing_title text not null default '',
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  buyer_name text not null default '',
  seller_id uuid not null references public.profiles (id) on delete restrict,
  kind text not null check (kind in ('rental', 'purchase')),
  start_date date,
  end_date date,
  handoff public.handoff_method not null,
  -- Only the buyer and seller can see the shipping address.
  shipping_address text check (char_length(shipping_address) <= 300),
  price_cents integer not null check (price_cents >= 0),
  shipping_cents integer not null default 0 check (shipping_cents >= 0),
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  status public.closet_status not null default 'requested',
  deposit_status public.deposit_status not null default 'none',
  deposit_payment_intent_id text unique,
  stripe_customer_id text,
  payment_method_id text,
  seller_note text check (char_length(seller_note) <= 500),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  handed_off_at timestamptz,
  returned_at timestamptz,
  deposit_released_at timestamptz,
  cancelled_at timestamptz,
  check (kind = 'purchase' or (start_date is not null and end_date >= start_date)),
  -- The same outfit can't be rented to two people on overlapping days.
  constraint closet_orders_no_overlap exclude using gist (
    listing_id with =,
    daterange(start_date, end_date, '[]') with &&
  ) where (kind = 'rental' and status in ('requested', 'paid', 'handed_off'))
);

create index closet_orders_listing_idx on public.closet_orders (listing_id);
create index closet_orders_buyer_idx on public.closet_orders (buyer_id, created_at desc);
create index closet_orders_seller_idx on public.closet_orders (seller_id, created_at desc);

alter table public.closet_orders enable row level security;
create policy "The buyer, the seller, and admins see a closet order" on public.closet_orders for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()) or (select private.is_admin()));
revoke all on public.closet_orders from anon, authenticated;
grant select on public.closet_orders to authenticated;

alter table public.orders
  add constraint orders_closet_order_id_fkey foreign key (closet_order_id) references public.closet_orders (id) on delete set null;
create index orders_closet_order_idx on public.orders (closet_order_id);

-- Days an outfit is already rented, without saying by whom.
create function public.closet_booked_ranges(target_listing uuid)
returns table (start_date date, end_date date)
language sql
stable
security definer
set search_path = ''
as $$
  select o.start_date, o.end_date
  from public.closet_orders o
  join public.closet_listings l on l.id = o.listing_id
  where o.listing_id = target_listing and l.status = 'approved'
    and o.kind = 'rental' and o.status in ('requested', 'paid', 'handed_off')
    and o.end_date >= private.seattle_today();
$$;

revoke all on function public.closet_booked_ranges(uuid) from public;
grant execute on function public.closet_booked_ranges(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Outfit photos
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('closet-photos', 'closet-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "People upload outfit photos to their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'closet-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Uploaders and admins can see their outfit photo records"
  on storage.objects for select to authenticated
  using (bucket_id = 'closet-photos' and (owner_id = (select auth.uid())::text or (select private.is_admin())));
create policy "Uploaders and admins can delete outfit photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'closet-photos' and (owner_id = (select auth.uid())::text or (select private.is_admin())));

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
