-- =====================================================================================
-- Initial schema — catalog, people & inquiries, staff & roles, audit, analytics.
-- See docs/SPEC.md §4 (data model) and §8 (security checklist).
--
-- SECURITY MODEL (read this first)
--   • RLS is enabled on EVERY table. No table grants anything to `anon` (the public).
--   • The public storefront reads ONLY the `storefront_*` views defined at the bottom.
--     Those views expose safe columns, only visible rows, and null out prices that the
--     admin chose to hide. Base tables are never readable by the public.
--   • Staff use the admin panel signed in (`authenticated`); RLS policies check their
--     role via private.has_role(...). Staff writes are captured by the audit trigger.
--   • Inquiries/events are inserted by the server (secret key) after validation,
--     Turnstile and rate limiting — the public cannot insert directly.
--   • Helper functions live in the `private` schema, which is NOT exposed by the API.
-- =====================================================================================

create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- -------------------------------------------------------------------------------------
-- Enums
-- -------------------------------------------------------------------------------------
create type public.staff_role as enum ('owner', 'admin', 'catalog_manager', 'sales_agent', 'viewer');
create type public.record_status as enum ('active', 'inactive');
create type public.product_status as enum ('draft', 'active', 'inactive', 'archived');
create type public.price_mode as enum ('show', 'on_request', 'hidden');
create type public.availability as enum ('in_stock', 'out_of_stock', 'made_to_order', 'coming_soon');
create type public.attribute_type as enum ('text', 'number', 'select', 'multiselect', 'colour');
create type public.source_type as enum ('amazon', 'flipkart', 'local_shop', 'wholesaler', 'manufacturer', 'other');
create type public.inquiry_status as enum ('new', 'contacted', 'negotiating', 'converted', 'lost', 'spam');

-- -------------------------------------------------------------------------------------
-- Generic helpers
-- -------------------------------------------------------------------------------------
create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Reusable domain-ish checks
create function private.is_slug(v text) returns boolean
language sql immutable set search_path = '' as $$
  select v ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(v) between 1 and 120
$$;

create function private.is_e164(v text) returns boolean
language sql immutable set search_path = '' as $$
  select v ~ '^\+[1-9][0-9]{7,14}$'
$$;

-- -------------------------------------------------------------------------------------
-- Staff & roles
-- -------------------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users (id) on delete cascade,
  full_name text not null check (length(full_name) between 1 and 120),
  email text not null unique check (email = lower(email) and position('@' in email) > 1),
  phone_e164 text check (phone_e164 is null or private.is_e164(phone_e164)),
  role public.staff_role not null default 'viewer',
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Exactly one owner at most.
create unique index staff_single_owner on public.staff (role) where role = 'owner';

/** Role of the signed-in user, or NULL if they are not active staff. */
create function private.current_staff_role() returns public.staff_role
language sql stable security definer set search_path = '' as $$
  select s.role from public.staff s
  where s.auth_user_id = (select auth.uid()) and s.is_active
$$;

create function private.current_staff_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.staff s
  where s.auth_user_id = (select auth.uid()) and s.is_active
$$;

create function private.has_role(variadic roles public.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_staff_role() = any (roles), false)
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.current_staff_role() is not null
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- -------------------------------------------------------------------------------------
-- Catalog: categories (unlimited depth)
-- -------------------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict,
  name text not null check (length(name) between 1 and 120),
  slug text not null check (private.is_slug(slug)),
  path text not null default '',           -- maintained by trigger, e.g. "fashion/women/suits"
  depth int not null default 0,            -- maintained by trigger (0 = top level)
  description text,
  image_path text,
  sort_order int not null default 0,
  status public.record_status not null default 'active',
  seo_title text check (seo_title is null or length(seo_title) <= 70),
  seo_description text check (seo_description is null or length(seo_description) <= 170),
  og_image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_slug_unique_per_parent unique nulls not distinct (parent_id, slug)
);
create unique index categories_path_unique on public.categories (path);
create index categories_parent_idx on public.categories (parent_id, sort_order);

/** Computes path/depth from the parent and rejects cycles. */
create function private.categories_compute_path() returns trigger
language plpgsql set search_path = '' as $$
declare
  parent_path text;
  parent_depth int;
begin
  if new.parent_id is null then
    new.path := new.slug;
    new.depth := 0;
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'A category cannot be its own parent';
  end if;

  -- Reject cycles: the new parent must not be a descendant of this category.
  if tg_op = 'UPDATE' and exists (
    with recursive ancestors as (
      select c.id, c.parent_id from public.categories c where c.id = new.parent_id
      union all
      select c.id, c.parent_id from public.categories c join ancestors a on c.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'Moving this category there would create a loop';
  end if;

  select c.path, c.depth into parent_path, parent_depth
  from public.categories c where c.id = new.parent_id;

  if parent_depth >= 7 then
    raise exception 'Categories can be nested at most 8 levels deep';
  end if;

  new.path := parent_path || '/' || new.slug;
  new.depth := parent_depth + 1;
  return new;
end $$;

create trigger categories_compute_path
before insert or update on public.categories
for each row execute function private.categories_compute_path();

/** When a category's path changes, re-compute its children (which cascades down). */
create function private.categories_cascade_path() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.path is distinct from old.path then
    update public.categories set updated_at = now() where parent_id = new.id;
  end if;
  return null;
end $$;

create trigger categories_cascade_path
after update on public.categories
for each row execute function private.categories_cascade_path();

-- -------------------------------------------------------------------------------------
-- Catalog: attributes
-- -------------------------------------------------------------------------------------
create table public.attributes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  slug text not null unique check (private.is_slug(slug)),
  type public.attribute_type not null default 'text',
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  unit text check (unit is null or length(unit) <= 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.category_attributes (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  attribute_id uuid not null references public.attributes (id) on delete cascade,
  is_filterable boolean not null default true,
  is_variant_axis boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, attribute_id)
);
create index category_attributes_attribute_idx on public.category_attributes (attribute_id);

-- -------------------------------------------------------------------------------------
-- Catalog: products, variants, images
-- -------------------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 160),
  slug text not null unique check (private.is_slug(slug)),
  short_description text check (short_description is null or length(short_description) <= 300),
  description text,
  primary_category_id uuid not null references public.categories (id) on delete restrict,
  brand text,
  price_mode public.price_mode not null default 'show',
  price_paise bigint check (price_paise is null or price_paise >= 0),
  compare_at_price_paise bigint check (compare_at_price_paise is null or compare_at_price_paise >= 0),
  track_stock boolean not null default false,
  stock_qty int check (stock_qty is null or stock_qty >= 0),
  availability public.availability not null default 'in_stock',
  status public.product_status not null default 'draft',
  is_featured boolean not null default false,
  publish_at timestamptz,
  seo_title text check (seo_title is null or length(seo_title) <= 70),
  seo_description text check (seo_description is null or length(seo_description) <= 170),
  og_image_path text,
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(brand, '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(short_description, '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_price_required_when_shown
    check (price_mode <> 'show' or price_paise is not null),
  constraint products_stock_required_when_tracked
    check (not track_stock or stock_qty is not null)
);
create index products_primary_category_idx on public.products (primary_category_id);
create index products_status_idx on public.products (status, publish_at);
create index products_featured_idx on public.products (is_featured) where is_featured;
create index products_search_idx on public.products using gin (search_vector);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (product_id, category_id)
);
create index product_categories_category_idx on public.product_categories (category_id);

/** The primary category is always also a membership. */
create function private.products_sync_primary_category() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.product_categories (product_id, category_id)
  values (new.id, new.primary_category_id)
  on conflict (product_id, category_id) do nothing;
  return null;
end $$;

create trigger products_sync_primary_category
after insert or update of primary_category_id on public.products
for each row execute function private.products_sync_primary_category();

create table public.product_attribute_values (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  attribute_id uuid not null references public.attributes (id) on delete cascade,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, attribute_id)
);
create index product_attribute_values_attribute_idx on public.product_attribute_values (attribute_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku text unique,
  options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object'),
  price_override_paise bigint check (price_override_paise is null or price_override_paise >= 0),
  track_stock boolean not null default false,
  stock_qty int check (stock_qty is null or stock_qty >= 0),
  availability public.availability not null default 'in_stock',
  status public.record_status not null default 'active',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_variants_stock_required_when_tracked
    check (not track_stock or stock_qty is not null)
);
create index product_variants_product_idx on public.product_variants (product_id, sort_order);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  storage_path text not null,               -- base path; sized files are <path>-<width>.webp
  widths int[] not null default '{}',
  width int, height int,                    -- original dimensions (prevents layout shift)
  alt text not null check (length(alt) between 3 and 200),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);
create index product_images_variant_idx on public.product_images (variant_id);

-- 🔒 Admin-only. No storefront view exposes this table.
create table public.product_sourcing (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  source_type public.source_type not null,
  source_name text,
  source_url text check (source_url is null or source_url ~* '^https?://'),
  contact_phone text,
  cost_price_paise bigint check (cost_price_paise is null or cost_price_paise >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_sourcing_product_idx on public.product_sourcing (product_id);

-- -------------------------------------------------------------------------------------
-- Catalog: edits (curated collections)
-- -------------------------------------------------------------------------------------
create table public.edits (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  slug text not null unique check (private.is_slug(slug)),
  description text,
  hero_image_path text,
  status public.record_status not null default 'active',
  sort_order int not null default 0,
  seo_title text check (seo_title is null or length(seo_title) <= 70),
  seo_description text check (seo_description is null or length(seo_description) <= 170),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.edit_products (
  id uuid primary key default gen_random_uuid(),
  edit_id uuid not null references public.edits (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (edit_id, product_id)
);
create index edit_products_product_idx on public.edit_products (product_id);

-- -------------------------------------------------------------------------------------
-- SEO: redirects & search synonyms
-- -------------------------------------------------------------------------------------
create table public.redirects (
  id uuid primary key default gen_random_uuid(),
  from_path text not null unique check (from_path ~ '^/'),
  to_path text not null check (to_path ~ '^/'),
  status_code int not null default 308 check (status_code in (301, 302, 307, 308)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_path <> to_path)
);

/** Adds a permanent redirect, collapsing chains (A→B, B→C becomes A→C, B→C). */
-- SECURITY DEFINER: a catalog_manager renaming a product must still get its redirect, even
-- though only owner/admin may edit redirects by hand.
create function private.add_redirect(p_from text, p_to text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_from = p_to then return; end if;
  delete from public.redirects where from_path = p_to;          -- the new URL is live again
  update public.redirects set to_path = p_to where to_path = p_from;
  insert into public.redirects (from_path, to_path) values (p_from, p_to)
  on conflict (from_path) do update set to_path = excluded.to_path, updated_at = now();
end $$;

create function private.products_slug_redirect() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.slug <> old.slug then
    perform private.add_redirect('/p/' || old.slug, '/p/' || new.slug);
  end if;
  return null;
end $$;

create trigger products_slug_redirect
after update of slug on public.products
for each row execute function private.products_slug_redirect();

create function private.categories_path_redirect() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.path <> old.path then
    perform private.add_redirect('/c/' || old.path, '/c/' || new.path);
  end if;
  return null;
end $$;

create trigger categories_path_redirect
after update on public.categories
for each row execute function private.categories_path_redirect();

create table public.search_synonyms (
  id uuid primary key default gen_random_uuid(),
  term text not null unique check (term = lower(term) and length(term) between 1 and 60),
  synonyms text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.site_settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- -------------------------------------------------------------------------------------
-- People & inquiries
-- -------------------------------------------------------------------------------------
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text not null unique check (private.is_e164(phone_e164)),
  name text check (name is null or length(name) <= 120),
  first_seen_at timestamptz not null default now(),
  last_inquiry_at timestamptz,
  tags text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.visitors (
  id uuid primary key,                      -- random id from the first-party cookie
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  first_referrer text,
  first_utm jsonb,
  first_landing_path text,
  device_type text,
  browser text,
  os text,
  country text,
  region text,
  city text,
  contact_id uuid references public.contacts (id) on delete set null,
  user_id uuid,                             -- customer accounts arrive in a later phase
  created_at timestamptz not null default now()
);
create index visitors_contact_idx on public.visitors (contact_id);
create index visitors_last_seen_idx on public.visitors (last_seen_at);

/** Short human-friendly reference, e.g. INQ-7K3P9 (no 0/O/1/I to avoid confusion). */
create function private.generate_ref_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text := 'INQ-';
begin
  for i in 1..5 loop
    code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return code;
end $$;

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique default private.generate_ref_code(),
  visitor_id uuid references public.visitors (id) on delete set null,
  contact_id uuid references public.contacts (id) on delete set null,
  user_id uuid,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  quantity int check (quantity is null or quantity between 1 and 100000),
  message text check (message is null or length(message) <= 1000),
  name text check (name is null or length(name) <= 120),
  phone_e164 text check (phone_e164 is null or private.is_e164(phone_e164)),
  source_path text,
  referrer text,
  utm jsonb,
  status public.inquiry_status not null default 'new',
  assigned_to uuid references public.staff (id) on delete set null,
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index inquiries_status_idx on public.inquiries (status, created_at desc);
create index inquiries_contact_idx on public.inquiries (contact_id);
create index inquiries_visitor_idx on public.inquiries (visitor_id);
create index inquiries_product_idx on public.inquiries (product_id);
create index inquiries_assigned_idx on public.inquiries (assigned_to);

create table public.inquiry_status_history (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries (id) on delete cascade,
  from_status public.inquiry_status,
  to_status public.inquiry_status not null,
  changed_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index inquiry_status_history_inquiry_idx on public.inquiry_status_history (inquiry_id, created_at);

create function private.inquiries_track_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.inquiry_status_history (inquiry_id, from_status, to_status, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, private.current_staff_id());
  end if;
  return null;
end $$;

create trigger inquiries_track_status
after insert or update of status on public.inquiries
for each row execute function private.inquiries_track_status();

-- -------------------------------------------------------------------------------------
-- Analytics (tracking & dashboards are built in Phase 4)
-- -------------------------------------------------------------------------------------
create table public.events (
  id bigint generated always as identity primary key,
  visitor_id uuid,
  session_id uuid,
  type text not null check (type ~ '^[a-z_]{2,40}$'),
  path text,
  product_id uuid,
  category_id uuid,
  edit_id uuid,
  referrer text,
  utm jsonb,
  device_type text,
  country text,
  city text,
  props jsonb,
  at timestamptz not null default now()
);
create index events_at_idx on public.events using brin (at);
create index events_type_at_idx on public.events (type, at);
create index events_product_idx on public.events (product_id, at) where product_id is not null;
create index events_category_idx on public.events (category_id, at) where category_id is not null;

create table public.daily_metrics (
  date date not null,
  dimension text not null,                  -- product | category | edit | source | search_term | city | device
  key text not null,
  views int not null default 0,
  unique_visitors int not null default 0,
  whatsapp_clicks int not null default 0,
  inquiries int not null default 0,
  primary key (date, dimension, key)
);

-- -------------------------------------------------------------------------------------
-- Audit log (append-only)
-- -------------------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  staff_id uuid references public.staff (id) on delete set null,
  auth_user_id uuid,
  action text not null,                     -- INSERT | UPDATE | DELETE
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, at desc);
create index audit_log_at_idx on public.audit_log (at desc);

create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  -- Skip no-op updates (e.g. touch of updated_at only).
  if tg_op = 'UPDATE' and (old_row - 'updated_at') = (new_row - 'updated_at') then
    return null;
  end if;
  insert into public.audit_log (staff_id, auth_user_id, action, entity_type, entity_id, before, after)
  values (
    private.current_staff_id(),
    (select auth.uid()),
    tg_op,
    tg_table_name,
    coalesce(new_row ->> 'id', old_row ->> 'id', new_row ->> 'key', old_row ->> 'key'),
    old_row,
    new_row
  );
  return null;
end $$;

-- -------------------------------------------------------------------------------------
-- updated_at + audit triggers
-- -------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'staff', 'categories', 'attributes', 'category_attributes', 'products',
    'product_attribute_values', 'product_variants', 'product_images', 'product_sourcing',
    'edits', 'redirects', 'search_synonyms', 'site_settings', 'contacts', 'inquiries'
  ] loop
    execute format(
      'create trigger %1$s_set_updated_at before update on public.%1$I
       for each row execute function private.set_updated_at()', t);
  end loop;

  foreach t in array array[
    'staff', 'categories', 'attributes', 'category_attributes', 'products', 'product_categories',
    'product_attribute_values', 'product_variants', 'product_images', 'product_sourcing',
    'edits', 'edit_products', 'redirects', 'search_synonyms', 'site_settings', 'contacts', 'inquiries'
  ] loop
    execute format(
      'create trigger %1$s_audit after insert or update or delete on public.%1$I
       for each row execute function private.audit()', t);
  end loop;
end $$;

-- =====================================================================================
-- ROW LEVEL SECURITY
-- =====================================================================================
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    -- (Not FORCE: the storefront views and audit/redirect triggers run as the table owner
    -- and must see all rows. Owner = postgres, which is never used by the app.)
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Start from zero: nobody but service_role has any table privilege.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Catalog — any staff can read; owner/admin/catalog_manager can write.
do $$
declare t text;
begin
  foreach t in array array[
    'categories', 'attributes', 'category_attributes', 'products', 'product_categories',
    'product_attribute_values', 'product_variants', 'product_images', 'product_sourcing',
    'edits', 'edit_products', 'search_synonyms'
  ] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy "staff can read" on public.%I for select to authenticated
       using ((select private.is_staff()))', t);
    execute format(
      'create policy "catalog roles can insert" on public.%I for insert to authenticated
       with check ((select private.has_role(''owner'', ''admin'', ''catalog_manager'')))', t);
    execute format(
      'create policy "catalog roles can update" on public.%I for update to authenticated
       using ((select private.has_role(''owner'', ''admin'', ''catalog_manager'')))
       with check ((select private.has_role(''owner'', ''admin'', ''catalog_manager'')))', t);
    execute format(
      'create policy "catalog roles can delete" on public.%I for delete to authenticated
       using ((select private.has_role(''owner'', ''admin'', ''catalog_manager'')))', t);
  end loop;
end $$;

-- Sourcing is sensitive (supplier + cost): override the generic "any staff can read".
drop policy "staff can read" on public.product_sourcing;
create policy "catalog roles can read sourcing" on public.product_sourcing for select to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')));

-- Owner/admin-only settings.
do $$
declare t text;
begin
  foreach t in array array['redirects', 'site_settings'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy "staff can read" on public.%I for select to authenticated
       using ((select private.is_staff()))', t);
    execute format(
      'create policy "owner/admin can write" on public.%I for all to authenticated
       using ((select private.has_role(''owner'', ''admin'')))
       with check ((select private.has_role(''owner'', ''admin'')))', t);
  end loop;
end $$;

-- People & inquiries — owner/admin/sales_agent. (Inserts come from the server.)
grant select, update on public.contacts, public.inquiries to authenticated;
grant select on public.visitors, public.inquiry_status_history to authenticated;

create policy "sales roles can read contacts" on public.contacts for select to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')));
create policy "sales roles can update contacts" on public.contacts for update to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')))
  with check ((select private.has_role('owner', 'admin', 'sales_agent')));

create policy "sales roles can read inquiries" on public.inquiries for select to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')));
create policy "sales roles can update inquiries" on public.inquiries for update to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')))
  with check ((select private.has_role('owner', 'admin', 'sales_agent')));

create policy "sales roles can read inquiry history" on public.inquiry_status_history
  for select to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')));

create policy "sales roles can read visitors" on public.visitors for select to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')));

-- Analytics — every staff role can read dashboards. Writes come from the server.
grant select on public.events, public.daily_metrics to authenticated;
create policy "staff can read events" on public.events for select to authenticated
  using ((select private.is_staff()));
create policy "staff can read metrics" on public.daily_metrics for select to authenticated
  using ((select private.is_staff()));

-- Staff — everyone sees their own row; owner/admin see all; only the owner manages staff
-- (creating staff also needs an auth user, which the server does with the secret key).
grant select, update on public.staff to authenticated;
create policy "staff can read own row" on public.staff for select to authenticated
  using (auth_user_id = (select auth.uid()));
create policy "owner/admin can read all staff" on public.staff for select to authenticated
  using ((select private.has_role('owner', 'admin')));
create policy "owner can update staff" on public.staff for update to authenticated
  using ((select private.has_role('owner')))
  with check ((select private.has_role('owner')));

-- Audit log — read-only, owner/admin.
grant select on public.audit_log to authenticated;
create policy "owner/admin can read audit log" on public.audit_log for select to authenticated
  using ((select private.has_role('owner', 'admin')));

-- =====================================================================================
-- PUBLIC STOREFRONT VIEWS — the ONLY things `anon` can read.
-- These run with the view owner's rights (security_invoker = false) ON PURPOSE: they are
-- the filter. They expose only safe columns of visible rows and hide non-public prices.
-- =====================================================================================

-- A category is visible if it and ALL its ancestors are active.
create view public.storefront_categories with (security_invoker = false) as
with recursive visible as (
  select c.* from public.categories c where c.parent_id is null and c.status = 'active'
  union all
  select c.* from public.categories c join visible v on c.parent_id = v.id where c.status = 'active'
)
select id, parent_id, name, slug, path, depth, description, image_path, sort_order,
       seo_title, seo_description, og_image_path, updated_at
from visible;

-- A product is visible if active, published, and its primary category is visible.
create view public.storefront_products with (security_invoker = false) as
select p.id, p.name, p.slug, p.short_description, p.description, p.primary_category_id,
       p.brand, p.price_mode,
       case when p.price_mode = 'show' then p.price_paise end as price_paise,
       case when p.price_mode = 'show' then p.compare_at_price_paise end as compare_at_price_paise,
       p.availability, p.is_featured, p.seo_title, p.seo_description, p.og_image_path,
       p.search_vector, p.created_at, p.updated_at
from public.products p
where p.status = 'active'
  and (p.publish_at is null or p.publish_at <= now())
  and exists (select 1 from public.storefront_categories c where c.id = p.primary_category_id);

create view public.storefront_product_categories with (security_invoker = false) as
select pc.product_id, pc.category_id
from public.product_categories pc
where exists (select 1 from public.storefront_products p where p.id = pc.product_id)
  and exists (select 1 from public.storefront_categories c where c.id = pc.category_id);

create view public.storefront_product_variants with (security_invoker = false) as
select v.id, v.product_id, v.options,
       case when p.price_mode = 'show' then v.price_override_paise end as price_override_paise,
       v.availability, v.sort_order
from public.product_variants v
join public.storefront_products p on p.id = v.product_id
where v.status = 'active';

create view public.storefront_product_images with (security_invoker = false) as
select i.id, i.product_id, i.variant_id, i.storage_path, i.widths, i.width, i.height, i.alt, i.sort_order
from public.product_images i
where exists (select 1 from public.storefront_products p where p.id = i.product_id);

create view public.storefront_product_attributes with (security_invoker = false) as
select pav.product_id, a.id as attribute_id, a.name, a.slug, a.type, a.unit, pav.value
from public.product_attribute_values pav
join public.attributes a on a.id = pav.attribute_id
where exists (select 1 from public.storefront_products p where p.id = pav.product_id);

create view public.storefront_category_attributes with (security_invoker = false) as
select ca.category_id, a.id as attribute_id, a.name, a.slug, a.type, a.options, a.unit,
       ca.is_filterable, ca.is_variant_axis, ca.sort_order
from public.category_attributes ca
join public.attributes a on a.id = ca.attribute_id
where exists (select 1 from public.storefront_categories c where c.id = ca.category_id);

create view public.storefront_edits with (security_invoker = false) as
select id, name, slug, description, hero_image_path, sort_order, seo_title, seo_description, updated_at
from public.edits where status = 'active';

create view public.storefront_edit_products with (security_invoker = false) as
select ep.edit_id, ep.product_id, ep.sort_order
from public.edit_products ep
where exists (select 1 from public.storefront_edits e where e.id = ep.edit_id)
  and exists (select 1 from public.storefront_products p where p.id = ep.product_id);

create view public.storefront_redirects with (security_invoker = false) as
select from_path, to_path, status_code from public.redirects;

create view public.storefront_search_synonyms with (security_invoker = false) as
select term, synonyms from public.search_synonyms;

do $$
declare v text;
begin
  for v in select viewname from pg_views where schemaname = 'public' and viewname like 'storefront\_%' loop
    execute format('revoke all on public.%I from anon, authenticated', v);
    execute format('grant select on public.%I to anon, authenticated', v);
  end loop;
end $$;

-- =====================================================================================
-- STORAGE — public product images bucket (staff-managed)
-- =====================================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/webp', 'image/avif', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "catalog roles can upload product images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can update product images" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and (select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can delete product images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and (select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "staff can list product images" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and (select private.is_staff()));

-- Function privileges: nothing in `private` is callable by the public.
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- Make future objects in public schema private by default too (defense in depth).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
