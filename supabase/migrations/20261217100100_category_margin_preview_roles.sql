-- D42 follow-up: the margin preview only answers the roles that may see pricing
-- (owner / admin / catalog manager). Others get no rows (they could already read products,
-- but have no business seeing what a margin change would do).
create or replace function public.category_margin_changes(p_category uuid, p_margin numeric)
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
    from public.categories c
    where c.id = p_category and (select private.has_role('owner', 'admin', 'catalog_manager'))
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
