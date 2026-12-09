-- Home page manager (decision D35).
--
-- The home page is a list of sections the staff edit in Admin → Home page:
--   hero       – the top block (small line, headline, text, 2 buttons, 2 photos). Exactly one.
--   categories – "Browse by category" (all main categories, or hand-picked ones)
--   products   – a product row like "Currently loved" (hand-picked, or automatic)
--   spotlight  – a feature block (small line, heading, text, button, 2 photos)
--   quote      – a short quote with a caption
-- Each section's words/settings live in `content` (JSON, checked by the app with Zod).
-- Hand-picked products/categories live in home_section_items (real foreign keys, so a
-- deleted product simply disappears from its sections).
-- The website reads only the storefront_home_* views: visible sections, live products only.

create type public.home_section_type as enum ('hero', 'categories', 'products', 'spotlight', 'quote');

create table public.home_sections (
  id uuid primary key default gen_random_uuid(),
  type public.home_section_type not null,
  is_visible boolean not null default true,
  sort_order int not null default 0,
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 16384),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index home_sections_order_idx on public.home_sections (sort_order);
-- Only one hero (it holds the page's main heading).
create unique index home_sections_one_hero on public.home_sections ((true)) where type = 'hero';

create table public.home_section_items (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.home_sections (id) on delete cascade,
  product_id uuid references public.products (id) on delete cascade,
  category_id uuid references public.categories (id) on delete cascade,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check (num_nonnulls(product_id, category_id) = 1),
  unique (section_id, product_id),
  unique (section_id, category_id)
);
create index home_section_items_section_idx on public.home_section_items (section_id, sort_order);
create index home_section_items_product_idx on public.home_section_items (product_id);
create index home_section_items_category_idx on public.home_section_items (category_id);

-- The hero can't be deleted (it can be hidden or edited).
create function private.home_hero_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.type = 'hero' then
    raise exception 'home_hero_cannot_be_deleted' using errcode = 'P0001';
  end if;
  return old;
end $$;
revoke all on function private.home_hero_guard() from public, anon, authenticated;
create trigger home_sections_hero_guard before delete on public.home_sections
  for each row execute function private.home_hero_guard();

-- updated_at + audit (who changed what, like the rest of the catalogue)
create trigger home_sections_set_updated_at before update on public.home_sections
  for each row execute function private.set_updated_at();
create trigger home_sections_audit after insert or update or delete on public.home_sections
  for each row execute function private.audit();
create trigger home_section_items_audit after insert or update or delete on public.home_section_items
  for each row execute function private.audit();

-- RLS: any staff can read; owner/admin/catalog_manager can write (same as the catalogue).
alter table public.home_sections enable row level security;
alter table public.home_section_items enable row level security;
do $$
declare t text;
begin
  foreach t in array array['home_sections', 'home_section_items'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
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

-- Public views: visible sections only; items only for live products / visible categories.
create view public.storefront_home_sections with (security_invoker = false) as
select id, type, sort_order, content, updated_at
from public.home_sections
where is_visible;

create view public.storefront_home_section_items with (security_invoker = false) as
select i.section_id, i.product_id, i.category_id, i.sort_order
from public.home_section_items i
where exists (select 1 from public.home_sections s where s.id = i.section_id and s.is_visible)
  and (
    (i.product_id is not null and exists (select 1 from public.storefront_products p where p.id = i.product_id))
    or (i.category_id is not null and exists (select 1 from public.storefront_categories c where c.id = i.category_id))
  );

revoke all on public.storefront_home_sections, public.storefront_home_section_items from anon, authenticated;
grant select on public.storefront_home_sections, public.storefront_home_section_items to anon, authenticated;

-- Starting content = exactly what the home page showed before this change.
do $$
declare
  first_cat text;
  e record;
  p1 uuid;
  p2 uuid;
begin
  select path into first_cat from public.categories
    where parent_id is null and status = 'active' order by sort_order, name limit 1;
  select id, name, slug, description into e from public.edits
    where status = 'active' order by sort_order limit 1;

  insert into public.home_sections (type, sort_order, content) values ('hero', 0, jsonb_build_object(
    'eyebrow', 'New season, considered',
    'line1', 'Things worth',
    'line2', 'keeping.',
    'text', 'Fabrics, objects and everyday tools, chosen slowly. See something you like? Ask us on WhatsApp — we''ll tell you everything.',
    'primary', jsonb_build_object('label', 'Explore the catalogue', 'href', coalesce('/c/' || first_cat, '')),
    'secondary', jsonb_build_object('label', coalesce(e.name, ''), 'href', coalesce('/edits/' || e.slug, '')),
    'photos', jsonb_build_array(null, null)
  ));

  insert into public.home_sections (type, sort_order, content) values ('categories', 1,
    jsonb_build_object('heading', 'Browse by category', 'mode', 'all'));

  insert into public.home_sections (type, sort_order, content) values ('products', 2, jsonb_build_object(
    'heading', 'Currently loved',
    'text', 'The pieces our visitors keep returning to this week.',
    'source', 'featured', 'categoryId', null, 'limit', 8
  ));

  if e.id is not null then
    select product_id into p1 from public.edit_products where edit_id = e.id order by sort_order limit 1;
    select product_id into p2 from public.edit_products where edit_id = e.id order by sort_order offset 1 limit 1;
    insert into public.home_sections (type, sort_order, content) values ('spotlight', 3, jsonb_build_object(
      'eyebrow', 'The Edit',
      'heading', e.name,
      'text', coalesce(e.description, ''),
      'button', jsonb_build_object('label', 'View the edit', 'href', '/edits/' || e.slug),
      'photos', jsonb_build_array(
        case when p1 is null then null else jsonb_build_object('kind', 'product', 'productId', p1) end,
        case when p2 is null then null else jsonb_build_object('kind', 'product', 'productId', p2) end
      )
    ));
  end if;

  insert into public.home_sections (type, sort_order, content) values ('quote', 4, jsonb_build_object(
    'quote', 'We would rather show you fewer things, and tell you everything about them.',
    'caption', 'How we choose'
  ));
end $$;
