-- Home page manager (D35): all-or-nothing helpers for the admin.
-- SECURITY INVOKER: they run with the caller's own rights, so the RLS rules on
-- home_sections / home_section_items still decide who may change what.

-- Replace a section's hand-picked products / categories in one step (order = array order).
create function public.set_home_section_items(p_section uuid, p_products uuid[], p_categories uuid[])
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(array_length(p_products, 1), 0) > 24 or coalesce(array_length(p_categories, 1), 0) > 24 then
    raise exception 'home_too_many_items' using errcode = 'P0001';
  end if;
  delete from public.home_section_items where section_id = p_section;
  insert into public.home_section_items (section_id, product_id, sort_order)
    select p_section, x.id, x.n - 1 from unnest(coalesce(p_products, '{}')) with ordinality as x(id, n);
  insert into public.home_section_items (section_id, category_id, sort_order)
    select p_section, x.id, x.n - 1 from unnest(coalesce(p_categories, '{}')) with ordinality as x(id, n);
end $$;

-- Save the order of all sections at once. The hero always stays first.
create function public.reorder_home_sections(p_ids uuid[])
returns int
language plpgsql security invoker set search_path = '' as $$
declare changed int;
begin
  update public.home_sections s
     set sort_order = case when s.type = 'hero' then 0 else x.n end
    from unnest(p_ids) with ordinality as x(id, n)
   where s.id = x.id and s.sort_order is distinct from (case when s.type = 'hero' then 0 else x.n end);
  get diagnostics changed = row_count;
  return changed;
end $$;

revoke all on function public.set_home_section_items(uuid, uuid[], uuid[]) from public, anon;
revoke all on function public.reorder_home_sections(uuid[]) from public, anon;
grant execute on function public.set_home_section_items(uuid, uuid[], uuid[]) to authenticated;
grant execute on function public.reorder_home_sections(uuid[]) to authenticated;
