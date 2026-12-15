-- Milan, part 1: accounts, roles, events, organizers, follows, and RSVPs.
--
-- Run the migration files in order on a new Supabase project (SQL Editor, or
-- `supabase db push`). Every table has row-level security on, and each role
-- gets only the privileges it needs:
--   anon (signed out)   reads approved events, categories, traditions, organizer pages
--   customer            RSVPs, follows organizers, edits their profile, applies to organize or sell
--   organizer           also submits and edits their own events (edits go back to review)
--   vendor              runs an approved vendor profile (part 2)
--   admin               approves and removes listings, sets roles

-- ---------------------------------------------------------------------------
-- Types and helpers
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('customer', 'organizer', 'vendor', 'admin');
create type public.event_status as enum ('pending', 'approved', 'rejected', 'cancelled');
create type public.age_group as enum ('all', 'kids', 'adults');
create type public.rsvp_status as enum ('going', 'interested');
create type public.request_status as enum ('pending', 'approved', 'declined');

-- Helpers that policies call. They live outside `public` so the API never exposes them.
create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- Today's date where every event happens.
create function private.seattle_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Los_Angeles')::date;
$$;

-- "Garba Night!" -> "garba-night-1a2b3c": readable, and unique thanks to the id suffix.
create function private.slugify(title text, id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(trim(both '-' from left(regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g'), 60)), ''), 'listing')
         || '-' || left(replace(id::text, '-', ''), 6);
$$;

-- ---------------------------------------------------------------------------
-- Profiles: one per account, created automatically at sign-up
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text not null default '' check (char_length(display_name) <= 80),
  city text check (char_length(city) <= 60),
  avatar_url text check (avatar_url is null or avatar_url ~* '^https://'),
  organization_name text check (char_length(organization_name) <= 100),
  role public.app_role not null default 'customer',
  accepted_terms_at timestamptz,
  created_at timestamptz not null default now()
);

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())), false);
$$;

create function private.can_organize()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.role in ('organizer', 'admin') from public.profiles p where p.id = (select auth.uid())), false);
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.can_organize() from public;
grant execute on function private.is_admin() to anon, authenticated, service_role;
grant execute on function private.can_organize() to anon, authenticated, service_role;
grant execute on function private.seattle_today() to anon, authenticated, service_role;
grant execute on function private.slugify(text, uuid) to anon, authenticated, service_role;

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url, accepted_terms_at)
  values (
    new.id,
    new.email,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ), 80),
    case when new.raw_user_meta_data ->> 'avatar_url' ~* '^https://' then new.raw_user_meta_data ->> 'avatar_url' end,
    -- The sign-up form only submits once the person ticks "I agree to the Terms and Privacy Policy".
    case when (new.raw_user_meta_data ->> 'accepted_terms') = 'true' then now() end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

alter table public.profiles enable row level security;

create policy "People see their own profile; admins see everyone"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy "People edit their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Role and email can't be changed through the API; admins change roles with set_user_role().
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, city, avatar_url, organization_name, accepted_terms_at) on public.profiles to authenticated;

create function public.set_user_role(target_user uuid, new_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;
  if target_user = (select auth.uid()) and new_role <> 'admin' then
    raise exception 'You can''t remove your own admin role' using errcode = '42501';
  end if;
  update public.profiles set role = new_role where id = target_user;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_user_role(uuid, public.app_role) from public, anon;
grant execute on function public.set_user_role(uuid, public.app_role) to authenticated;

-- ---------------------------------------------------------------------------
-- Categories and traditions
-- ---------------------------------------------------------------------------

create table public.categories (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null unique check (char_length(name) between 2 and 40),
  color text not null default '#7A1230' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0
);

create table public.traditions (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null unique check (char_length(name) between 2 and 40),
  sort_order integer not null default 0
);

alter table public.categories enable row level security;
alter table public.traditions enable row level security;

create policy "Anyone can read categories" on public.categories for select to anon, authenticated using (true);
create policy "Admins manage categories" on public.categories for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Anyone can read traditions" on public.traditions for select to anon, authenticated using (true);
create policy "Admins manage traditions" on public.traditions for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

revoke all on public.categories, public.traditions from anon, authenticated;
grant select on public.categories, public.traditions to anon, authenticated;
grant insert, update, delete on public.categories, public.traditions to authenticated;

-- ---------------------------------------------------------------------------
-- Organizers: approved once, then they get a public page people can follow
-- ---------------------------------------------------------------------------

create table public.organizer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  organization_name text not null check (char_length(organization_name) between 2 and 100),
  website text check (website is null or (website ~* '^https?://' and char_length(website) <= 300)),
  about text not null default '' check (char_length(about) <= 1000),
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

create unique index organizer_requests_one_open_per_user on public.organizer_requests (user_id) where status = 'pending';
create index organizer_requests_reviewed_by_idx on public.organizer_requests (reviewed_by);

alter table public.organizer_requests enable row level security;

create policy "People see their own requests; admins see all"
  on public.organizer_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "Customers ask to become organizers"
  on public.organizer_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and not (select private.can_organize()));

revoke all on public.organizer_requests from anon, authenticated;
grant select on public.organizer_requests to authenticated;
grant insert (organization_name, website, about) on public.organizer_requests to authenticated;

create table public.organizers (
  id uuid primary key references public.profiles (id) on delete cascade,
  slug text not null unique,
  name text not null check (char_length(name) between 2 and 100),
  bio text not null default '' check (char_length(bio) <= 1000),
  website text check (website is null or (website ~* '^https?://' and char_length(website) <= 300)),
  created_at timestamptz not null default now()
);

alter table public.organizers enable row level security;

create policy "Organizer pages are public" on public.organizers for select to anon, authenticated using (true);
create policy "Organizers edit their own page" on public.organizers for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.organizers from anon, authenticated;
grant select on public.organizers to anon, authenticated;
grant update (name, bio, website) on public.organizers to authenticated;

create function public.review_organizer_request(target_request uuid, approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.organizer_requests;
begin
  if not private.is_admin() then
    raise exception 'Only admins can review organizer requests' using errcode = '42501';
  end if;
  update public.organizer_requests
  set status = case when approve then 'approved' else 'declined' end::public.request_status,
      reviewed_at = now(),
      reviewed_by = (select auth.uid())
  where id = target_request and status = 'pending'
  returning * into req;
  if not found then
    raise exception 'Request not found or already reviewed' using errcode = 'P0002';
  end if;
  if approve then
    update public.profiles
    set role = case when role = 'admin' then role else 'organizer' end,
        organization_name = coalesce(organization_name, req.organization_name)
    where id = req.user_id;
    insert into public.organizers (id, slug, name, bio, website)
    values (req.user_id, private.slugify(req.organization_name, req.user_id), req.organization_name, req.about, req.website)
    on conflict (id) do nothing;
  end if;
end;
$$;

revoke all on function public.review_organizer_request(uuid, boolean) from public, anon;
grant execute on function public.review_organizer_request(uuid, boolean) to authenticated;

create table public.follows (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, organizer_id)
);

create index follows_organizer_idx on public.follows (organizer_id);

alter table public.follows enable row level security;

create policy "People see who they follow" on public.follows for select to authenticated
  using (user_id = (select auth.uid()));
create policy "People follow as themselves" on public.follows for insert to authenticated
  with check (user_id = (select auth.uid()) and organizer_id <> (select auth.uid()));
create policy "People unfollow" on public.follows for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.follows from anon, authenticated;
grant select, delete on public.follows to authenticated;
grant insert (organizer_id) on public.follows to authenticated;

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default '', -- set by the insert trigger
  organizer_id uuid default auth.uid() references public.profiles (id) on delete set null,
  organizer_name text not null check (char_length(organizer_name) between 2 and 100),
  title text not null check (char_length(title) between 4 and 120),
  summary text not null default '' check (char_length(summary) <= 200),
  description text not null default '' check (char_length(description) <= 5000),
  category_id text not null references public.categories (id),
  tradition_id text references public.traditions (id),
  age_group public.age_group not null default 'all',
  age_note text check (char_length(age_note) <= 60),
  -- Local Seattle-area wall-clock date and times. An end time earlier than the start means it ends after midnight.
  event_date date not null,
  start_time time not null,
  end_time time,
  venue_name text not null check (char_length(venue_name) between 2 and 120),
  address text not null check (char_length(address) between 5 and 200),
  city text not null check (char_length(city) between 2 and 60),
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  -- Lowest ticket price in US dollars; 0 means free.
  price numeric(8, 2) not null default 0 check (price >= 0 and price <= 10000),
  ticket_url text check (ticket_url is null or (ticket_url ~* '^https?://' and char_length(ticket_url) <= 500)),
  -- The organizer's own page or post about the event, so people can confirm details.
  source_url text check (source_url is null or (source_url ~* '^https?://' and char_length(source_url) <= 500)),
  -- When an admin last checked the listing against its source.
  checked_on date,
  -- Uploaded photos are stored in the event-images bucket under <organizer id>/...; only seed data sets image_url.
  image_path text check (image_path is null or char_length(image_path) <= 300),
  image_url text check (image_url is null or image_url ~* '^https://'),
  status public.event_status not null default 'pending',
  review_note text check (char_length(review_note) <= 500),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

create index events_status_date_idx on public.events (status, event_date);
create index events_organizer_idx on public.events (organizer_id);
create index events_category_idx on public.events (category_id);
create index events_tradition_idx on public.events (tradition_id);
create index events_reviewed_by_idx on public.events (reviewed_by);

create function private.events_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.slug := private.slugify(new.title, new.id);
  if not new.is_sample then
    -- Everything except sample data goes through review, and must say where people can confirm it.
    new.status := 'pending';
    if coalesce(new.source_url, '') = '' then
      raise exception 'Add an official source link for the event' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger events_before_insert
  before insert on public.events
  for each row execute function private.events_before_insert();

create function private.events_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  -- When a signed-in user other than an admin edits an event, it goes back to
  -- review, so a live listing can't change without an admin seeing it.
  -- Maintenance run directly on the database has no signed-in user.
  if (select auth.uid()) is not null and not private.is_admin() then
    if old.status = 'cancelled' then
      raise exception 'Cancelled events can''t be edited' using errcode = '42501';
    end if;
    new.status := 'pending';
    new.review_note := null;
    new.reviewed_at := null;
    new.reviewed_by := null;
    if coalesce(new.source_url, '') = '' and not new.is_sample then
      raise exception 'Add an official source link for the event' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger events_before_update
  before update on public.events
  for each row execute function private.events_before_update();

alter table public.events enable row level security;

create policy "Approved and cancelled events are public; organizers see their own; admins see all"
  on public.events for select to anon, authenticated
  using (
    status in ('approved', 'cancelled')
    or organizer_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy "Organizers submit events as themselves"
  on public.events for insert to authenticated
  with check (organizer_id = (select auth.uid()) and (select private.can_organize()));

create policy "Organizers edit their own events; admins edit any"
  on public.events for update to authenticated
  using ((organizer_id = (select auth.uid()) and (select private.can_organize())) or (select private.is_admin()))
  with check ((organizer_id = (select auth.uid()) and (select private.can_organize())) or (select private.is_admin()));

create policy "Organizers delete their own events; admins delete any"
  on public.events for delete to authenticated
  using (organizer_id = (select auth.uid()) or (select private.is_admin()));

-- Organizers write only the listing's own fields. Status, slug, sample flag,
-- checked date, and review fields change only through triggers and functions.
revoke all on public.events from anon, authenticated;
grant select on public.events to anon, authenticated;
grant delete on public.events to authenticated;
grant insert (
  organizer_name, title, summary, description, category_id, tradition_id, age_group, age_note, event_date, start_time, end_time,
  venue_name, address, city, lat, lng, price, ticket_url, source_url, image_path
) on public.events to authenticated;
grant update (
  organizer_name, title, summary, description, category_id, tradition_id, age_group, age_note, event_date, start_time, end_time,
  venue_name, address, city, lat, lng, price, ticket_url, source_url, image_path
) on public.events to authenticated;

create function public.review_event(target_event uuid, approve boolean, reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can review events' using errcode = '42501';
  end if;
  update public.events
  set status = case when approve then 'approved' else 'rejected' end::public.event_status,
      review_note = case when approve then null else left(nullif(trim(reason), ''), 500) end,
      -- Approving means an admin checked the listing against its source today.
      checked_on = case when approve then private.seattle_today() else checked_on end,
      reviewed_at = now(),
      reviewed_by = (select auth.uid())
  where id = target_event and status <> 'cancelled';
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.mark_event_checked(target_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can mark events checked' using errcode = '42501';
  end if;
  update public.events set checked_on = private.seattle_today() where id = target_event;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.review_event(uuid, boolean, text) from public, anon;
revoke all on function public.mark_event_checked(uuid) from public, anon;
grant execute on function public.review_event(uuid, boolean, text) to authenticated;
grant execute on function public.mark_event_checked(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RSVPs: free Going / Interested on approved events
-- ---------------------------------------------------------------------------

create table public.rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status public.rsvp_status not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index rsvps_user_idx on public.rsvps (user_id);

alter table public.rsvps enable row level security;

create policy "People see their own RSVPs" on public.rsvps for select to authenticated
  using (user_id = (select auth.uid()));
create policy "People RSVP to approved events as themselves" on public.rsvps for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.events e where e.id = event_id and e.status = 'approved')
  );
create policy "People change their own RSVPs" on public.rsvps for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "People remove their own RSVPs" on public.rsvps for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.rsvps from anon, authenticated;
grant select, delete on public.rsvps to authenticated;
grant insert (event_id, status) on public.rsvps to authenticated;
grant update (status) on public.rsvps to authenticated;

-- Counts are public, but who RSVP'd stays private.
create function public.event_rsvp_counts(event_ids uuid[] default null)
returns table (event_id uuid, going bigint, interested bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id,
         count(*) filter (where r.status = 'going'),
         count(*) filter (where r.status = 'interested')
  from public.rsvps r
  join public.events e on e.id = r.event_id
  where e.status = 'approved'
    and (event_ids is null or r.event_id = any (event_ids))
  group by r.event_id;
$$;

revoke all on function public.event_rsvp_counts(uuid[]) from public;
grant execute on function public.event_rsvp_counts(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Photos: public to view; people upload only into their own folder
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Organizers upload event photos to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.can_organize())
  );

create policy "Uploaders and admins can see their event photo records"
  on storage.objects for select to authenticated
  using (bucket_id = 'event-images' and (owner_id = (select auth.uid())::text or (select private.is_admin())));

create policy "Uploaders and admins can delete event photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'event-images' and (owner_id = (select auth.uid())::text or (select private.is_admin())));

-- The server (with the secret key) handles payments, emails, and exports.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
