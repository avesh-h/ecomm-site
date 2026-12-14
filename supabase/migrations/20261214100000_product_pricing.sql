-- Product pricing: source price + margin (decision D37).
--
-- For every product we keep three numbers:
--   source_price  = the price at the source (supplier / site we copy from)   → product_pricing.source_price_paise
--   margin        = how much we add on top, in %  (₹1,000 + 20% = ₹1,200)   → product_pricing.margin_percent
--   our_price     = the price we sell at                                     → products.price_paise (unchanged;
--                   the one the website shows — kept in ONE place so it can never disagree)
--
-- A price typed by hand has no source price and no margin: then there is simply no row here
-- (or both are null). A margin always needs a source price.
--
-- 🔒 PRIVATE, like product_sourcing: only owner / admin / catalog manager can read or write it,
-- and no storefront_* view uses it, so visitors can never see what we pay or our margin.

create table public.product_pricing (
  id uuid primary key default gen_random_uuid(),           -- (the history log identifies rows by id)
  product_id uuid not null unique references public.products (id) on delete cascade,
  source_price_paise bigint check (source_price_paise is null or source_price_paise >= 0),
  margin_percent numeric(7, 2) check (margin_percent is null or margin_percent between -100 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_pricing_margin_needs_source check (margin_percent is null or source_price_paise is not null)
);

create trigger product_pricing_set_updated_at before update on public.product_pricing
  for each row execute function private.set_updated_at();
create trigger product_pricing_audit after insert or update or delete on public.product_pricing
  for each row execute function private.audit();

alter table public.product_pricing enable row level security;
revoke all on public.product_pricing from anon, authenticated;
grant select, insert, update, delete on public.product_pricing to authenticated;
grant select, insert, update, delete on public.product_pricing to service_role;

create policy "catalog roles can read pricing" on public.product_pricing for select to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can insert pricing" on public.product_pricing for insert to authenticated
  with check ((select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can update pricing" on public.product_pricing for update to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')))
  with check ((select private.has_role('owner', 'admin', 'catalog_manager')));
create policy "catalog roles can delete pricing" on public.product_pricing for delete to authenticated
  using ((select private.has_role('owner', 'admin', 'catalog_manager')));

-- Fill in what we already know: products whose supplier entry has a cost price get it as their
-- source price, with the margin their current price gives (rounded to 0.01 %).
insert into public.product_pricing (product_id, source_price_paise, margin_percent)
select distinct on (s.product_id)
  s.product_id,
  s.cost_price_paise,
  case when s.cost_price_paise > 0 and p.price_paise is not null
       then round((p.price_paise - s.cost_price_paise) * 100.0 / s.cost_price_paise, 2) end
from public.product_sourcing s
join public.products p on p.id = s.product_id
where s.cost_price_paise is not null
order by s.product_id, s.created_at;
