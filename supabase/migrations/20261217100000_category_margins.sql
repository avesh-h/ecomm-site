-- Category margins (decision D42), building on source price + margin (D37).
--
--   • A category can have its own margin % (category_pricing). A sub-category without one uses
--     its parent's, then the grandparent's… No site-wide default: with no margin anywhere up the
--     chain, a product simply keeps its price.
--   • A product with a source price either FOLLOWS its main category's margin (default) or keeps
--     its OWN margin (product_pricing.follows_category = false).
--   • Changing a category's margin is a preview → confirm step: category_margin_changes() lists
--     what would happen, apply_category_margin() does it all in one transaction, and refuses if
--     anything changed since the preview (fingerprint).
--   • Never touched: products with their own margin, products whose price was typed by hand (no
--     source price), variant prices. A "was" price that would no longer be higher is removed.
--
-- 🔒 PRIVATE like product_pricing: owner / admin / catalog manager only, never in a storefront view.

create table public.category_pricing (
  id uuid primary key default gen_random_uuid(),           -- (the history log identifies rows by id)
  category_id uuid not null unique references public.categories (id) on delete cascade,
  margin_percent numeric(7, 2) not null check (margin_percent between -100 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger category_pricing_set_updated_at before update on public.category_pricing
  for each row execute function private.set_updated_at();
create trigger category_pricing_audit after insert or update or delete on public.category_pricing
  for each row execute function private.audit();

alter table public.category_pricing enable row level security;
revoke all on public.category_pricing from anon, authenticated;
grant select, insert, update, delete on public.category_pricing to authenticated;
grant select, insert, update, delete on public.category_pricing to service_role;

create policy "catalog roles can read category pricing" on public.category_pricing for select to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can insert category pricing" on public.category_pricing for insert to authenticated
  with check ((select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can update category pricing" on public.category_pricing for update to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')))
  with check ((select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can delete category pricing" on public.category_pricing for delete to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')));

-- Every existing product with a source price starts out following its category (owner's choice).
-- Prices don't move: no category has a margin yet.
alter table public.product_pricing add column follows_category boolean not null default true;

-- ─────────────────────────────────────────────────────────────────────────────────────
-- What changing category p_category's margin to p_margin would do (null = "use the parent's").
-- One row per product whose MAIN category is p_category, or a sub-category of it that has no
-- margin of its own (those use p_category's). kind:
--   change    price moves to new_price_paise          same       already at that price
--   own       has its own margin → not touched        no_source  price typed by hand → not touched
--   no_margin no margin anywhere up the chain         too_low    would become ₹0 while shown → skipped
-- Same rounding as priceFromMargin() in src/lib/admin/pricing.ts: nearest ₹10.
-- SECURITY INVOKER: RLS applies, so other roles see nothing.
-- ─────────────────────────────────────────────────────────────────────────────────────
create function public.category_margin_changes(p_category uuid, p_margin numeric)
returns table (
  product_id uuid, product_name text, product_status public.product_status, category_name text, kind text,
  old_price_paise bigint, new_price_paise bigint, new_margin numeric, clears_was boolean, variant_prices int
)
language sql stable set search_path = '' as $$
  with recursive up as (               -- the parent chain, nearest first (for "use the parent's")
    select c.id, c.parent_id, 1 as lvl
    from public.categories c where c.id = (select parent_id from public.categories where id = p_category)
    union all
    select c.id, c.parent_id, up.lvl + 1 from public.categories c join up on c.id = up.parent_id
  ),
  tree as (                            -- p_category + sub-categories that inherit from it
    select c.id, c.name,
      coalesce(p_margin, (select cp.margin_percent from up join public.category_pricing cp on cp.category_id = up.id
                          order by up.lvl limit 1)) as m
    from public.categories c where c.id = p_category
    union all
    select c.id, c.name, tree.m from public.categories c join tree on c.parent_id = tree.id
    where not exists (select 1 from public.category_pricing cp where cp.category_id = c.id)
  ),
  r as (
    select p.id, p.name, p.status, t.name as cat, p.price_mode, p.price_paise, p.compare_at_price_paise,
      pp.source_price_paise as src, coalesce(pp.follows_category, false) as follows, t.m,
      case when pp.source_price_paise is not null and t.m is not null
           then greatest(0, round(pp.source_price_paise * (10000 + t.m * 100) / 10000000.0) * 1000)::bigint end as np,
      (select count(*) from public.product_variants v
        where v.product_id = p.id and v.price_override_paise is not null)::int as vp
    from tree t
    join public.products p on p.primary_category_id = t.id
    left join public.product_pricing pp on pp.product_id = p.id
  ),
  k as (
    select r.*,
      case when r.src is null then 'no_source'
           when not r.follows then 'own'
           when r.m is null then 'no_margin'
           when r.np = 0 and r.price_mode = 'show' then 'too_low'
           when r.np is not distinct from r.price_paise then 'same'
           else 'change' end as kind
    from r
  )
  select k.id, k.name, k.status, k.cat, k.kind, k.price_paise,
    case when k.kind in ('change', 'same') then k.np end,
    case when k.kind in ('change', 'same') then k.m end,
    k.kind = 'change' and k.compare_at_price_paise is not null and k.compare_at_price_paise <= k.np,
    k.vp
  from k
  order by k.cat, k.name, k.id;
$$;

-- A short code for "exactly this preview". apply_category_margin() refuses if it no longer matches.
create function public.category_margin_fingerprint(p_category uuid, p_margin numeric)
returns text
language sql stable set search_path = '' as $$
  select md5(coalesce(p_margin::text, 'parent') || '|' || coalesce(string_agg(
    concat_ws(':', c.product_id, c.kind, c.old_price_paise, c.new_price_paise, c.new_margin, c.clears_was),
    ',' order by c.product_id), ''))
  from public.category_margin_changes(p_category, p_margin) c;
$$;

-- Save the category's margin and re-price its products, all or nothing. Returns how many prices changed.
create function public.apply_category_margin(p_category uuid, p_margin numeric, p_fingerprint text)
returns int
language plpgsql set search_path = '' as $$
declare
  changed int;
begin
  if not (select private.has_role('owner', 'admin', 'catalog_manager')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.categories where id = p_category) then
    raise exception 'category_not_found' using errcode = 'P0002';
  end if;
  if p_margin is not null and (p_margin < -100 or p_margin > 10000) then
    raise exception 'margin out of range' using errcode = '22003';
  end if;

  -- One margin change at a time, so two people can't interleave.
  perform pg_advisory_xact_lock(hashtext('saar.category_margin'));
  if public.category_margin_fingerprint(p_category, p_margin) is distinct from p_fingerprint then
    raise exception 'stale_preview' using errcode = 'P0001';
  end if;

  if p_margin is null then
    delete from public.category_pricing where category_id = p_category;
  else
    insert into public.category_pricing (category_id, margin_percent) values (p_category, p_margin)
    on conflict (category_id) do update set margin_percent = excluded.margin_percent;
  end if;

  with c as (
    select * from public.category_margin_changes(p_category, p_margin) where kind in ('change', 'same')
  ),
  prices as (
    update public.products p
    set price_paise = c.new_price_paise,
        compare_at_price_paise = case when c.clears_was then null else p.compare_at_price_paise end
    from c where p.id = c.product_id and c.kind = 'change'
    returning p.id
  ),
  margins as (
    update public.product_pricing pp set margin_percent = c.new_margin
    from c where pp.product_id = c.product_id and pp.margin_percent is distinct from c.new_margin
    returning pp.id
  )
  select count(*) into changed from prices;
  return changed;
end $$;

revoke all on function public.category_margin_changes(uuid, numeric) from public, anon;
revoke all on function public.category_margin_fingerprint(uuid, numeric) from public, anon;
revoke all on function public.apply_category_margin(uuid, numeric, text) from public, anon;
grant execute on function public.category_margin_changes(uuid, numeric) to authenticated, service_role;
grant execute on function public.category_margin_fingerprint(uuid, numeric) to authenticated, service_role;
grant execute on function public.apply_category_margin(uuid, numeric, text) to authenticated, service_role;
