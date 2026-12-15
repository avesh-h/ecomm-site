-- Editable header menu + footer (decision D39). Edited in Admin → Content.
--
-- menu_items: the links in the website header and the two footer link columns.
--   menu      'header' | 'footer_1' | 'footer_2'
--   kind      'category' (links to a category, name follows the category unless a label is set)
--             'edit'     (a collection, same idea)
--             'link'     (any address on our site "/about" or an https:// link; label required)
-- A link to a hidden/deleted category or collection simply disappears from the website.
--
-- site_content: words that aren't products, one row per block (for now just 'footer'),
-- checked by the app with Zod.
--
-- Same permissions as the home page: any staff can read; owner/admin/catalog_manager can edit.
-- The website reads only the storefront_menu_items / storefront_site_content views.

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  menu text not null check (menu in ('header', 'footer_1', 'footer_2')),
  kind text not null check (kind in ('category', 'edit', 'link')),
  category_id uuid references public.categories (id) on delete cascade,
  edit_id uuid references public.edits (id) on delete cascade,
  label text check (label is null or length(label) between 1 and 40),
  href text check (href is null or (length(href) <= 500 and href ~ '^(/($|[^/\\])|https://[^\s]+$)' and href !~ '\s')),
  is_visible boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'category' and category_id is not null and edit_id is null and href is null)
    or (kind = 'edit' and edit_id is not null and category_id is null and href is null)
    or (kind = 'link' and href is not null and label is not null and category_id is null and edit_id is null)
  )
);
create index menu_items_menu_idx on public.menu_items (menu, sort_order);
create index menu_items_category_idx on public.menu_items (category_id);
create index menu_items_edit_idx on public.menu_items (edit_id);

create table public.site_content (
  key text primary key check (key in ('footer')),
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 8192),
  updated_at timestamptz not null default now()
);

-- Keep the lists short (the header has to fit one line on a laptop).
create function private.menu_items_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  max_items int := case when new.menu = 'header' then 10 else 20 end;
begin
  if (select count(*) from public.menu_items where menu = new.menu) >= max_items then
    raise exception 'menu_full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.menu_items_limit() from public, anon, authenticated;
create trigger menu_items_limit before insert on public.menu_items
  for each row execute function private.menu_items_limit();

create trigger menu_items_set_updated_at before update on public.menu_items
  for each row execute function private.set_updated_at();
create trigger site_content_set_updated_at before update on public.site_content
  for each row execute function private.set_updated_at();
create trigger menu_items_audit after insert or update or delete on public.menu_items
  for each row execute function private.audit();

-- RLS: any staff can read; owner/admin/catalog_manager can write.
alter table public.menu_items enable row level security;
alter table public.site_content enable row level security;
do $$
declare t text;
begin
  foreach t in array array['menu_items', 'site_content'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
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

-- Public views: visible links only, already turned into label + address.
-- Links to hidden categories/collections are left out.
create view public.storefront_menu_items with (security_invoker = false) as
select m.id, m.menu, m.sort_order,
       coalesce(m.label, c.name, e.name) as label,
       coalesce(m.href, '/c/' || c.path, '/edits/' || e.slug) as href
from public.menu_items m
left join public.storefront_categories c on c.id = m.category_id
left join public.storefront_edits e on e.id = m.edit_id
where m.is_visible
  and (m.kind = 'link' or c.id is not null or e.id is not null);

create view public.storefront_site_content with (security_invoker = false) as
select key, content, updated_at from public.site_content;

revoke all on public.storefront_menu_items, public.storefront_site_content from anon, authenticated;
grant select on public.storefront_menu_items, public.storefront_site_content to anon, authenticated;

-- Starting content = exactly what the website shows today.
insert into public.menu_items (menu, kind, category_id, sort_order)
select 'header', 'category', id, row_number() over (order by sort_order, name) - 1
from public.categories where parent_id is null and status = 'active';

insert into public.menu_items (menu, kind, category_id, sort_order)
select 'footer_1', 'category', id, row_number() over (order by sort_order, name) - 1
from public.categories where parent_id is null and status = 'active';

insert into public.menu_items (menu, kind, edit_id, sort_order)
select 'footer_2', 'edit', id, row_number() over (order by sort_order, name) - 1
from public.edits where status = 'active';

insert into public.site_content (key, content) values ('footer', jsonb_build_object(
  'heading', 'A considered catalogue of things worth keeping.',
  'text', 'Questions about sizing, fabric or availability? Every product has a WhatsApp button — hum jaldi reply karte hain.',
  'column1', 'Shop',
  'column2', 'Collections',
  'note', 'Prices in ₹, inclusive of all taxes.',
  'small', 'Made in India'
));
