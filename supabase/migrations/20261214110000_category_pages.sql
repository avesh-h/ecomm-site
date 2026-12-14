-- Category pages are split into pages of products (decision D38).
--
-- Addresses: /c/fashion/pants (page 1), /c/fashion/pants/page/2, /page/3 …
-- 1. "page" is reserved as a web address word, so no category may use the slug "page".
-- 2. storefront_category_page() returns ONE page of a category's live products (newest first)
--    plus the total, so the website never loads a whole category (or the whole catalogue)
--    just to show 24 cards. It reads only the public storefront_* views (security invoker),
--    so it can't return anything the website couldn't already see.

alter table public.categories
  add constraint categories_slug_not_page check (slug <> 'page');

create function public.storefront_category_page(p_category_ids uuid[], p_limit int, p_offset int)
returns table (product_id uuid, total bigint)
language sql stable security invoker set search_path = '' as $$
  select p.id, count(*) over ()
  from public.storefront_products p
  where exists (
    select 1 from public.storefront_product_categories pc
    where pc.product_id = p.id and pc.category_id = any (p_category_ids)
  )
  order by p.created_at desc, p.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0)
$$;

revoke all on function public.storefront_category_page(uuid[], int, int) from public;
grant execute on function public.storefront_category_page(uuid[], int, int) to anon, authenticated, service_role;
