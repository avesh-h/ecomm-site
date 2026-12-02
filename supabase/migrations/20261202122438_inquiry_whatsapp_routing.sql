-- Phase 3 · Part A — WhatsApp number routing for inquiries (decision D28).
-- Which number a product's WhatsApp inquiry goes to: product → its category → parent
-- categories → site default. Numbers are business numbers and are PUBLIC (they appear in
-- the wa.me link), so they are exposed through the storefront views.

alter table public.categories
  add column inquiry_whatsapp text check (inquiry_whatsapp is null or private.is_e164(inquiry_whatsapp));
alter table public.products
  add column inquiry_whatsapp text check (inquiry_whatsapp is null or private.is_e164(inquiry_whatsapp));

-- Site-wide default (owner's business number). Editable later in Admin → Settings.
insert into public.site_settings (key, value)
values ('inquiry.whatsapp_default', to_jsonb('+917984286922'::text))
on conflict (key) do nothing;

-- Storefront views: same columns as before + the new number at the end (keeps grants).
create or replace view public.storefront_categories with (security_invoker = false) as
with recursive visible as (
  select c.* from public.categories c where c.parent_id is null and c.status = 'active'
  union all
  select c.* from public.categories c join visible v on c.parent_id = v.id where c.status = 'active'
)
select id, parent_id, name, slug, path, depth, description, image_path, sort_order,
       seo_title, seo_description, og_image_path, updated_at, image_tone, inquiry_whatsapp
from visible;

create or replace view public.storefront_products with (security_invoker = false) as
select p.id, p.name, p.slug, p.short_description, p.description, p.primary_category_id,
       p.brand, p.price_mode,
       case when p.price_mode = 'show' then p.price_paise end as price_paise,
       case when p.price_mode = 'show' then p.compare_at_price_paise end as compare_at_price_paise,
       p.availability, p.is_featured, p.seo_title, p.seo_description, p.og_image_path,
       p.search_vector, p.created_at, p.updated_at, p.inquiry_whatsapp
from public.products p
where p.status = 'active'
  and (p.publish_at is null or p.publish_at <= now())
  and exists (select 1 from public.storefront_categories c where c.id = p.primary_category_id);

-- Public settings: ONLY whitelisted keys (never the whole settings table).
create view public.storefront_settings with (security_invoker = false) as
select key, value from public.site_settings
where key in ('inquiry.whatsapp_default');

revoke all on public.storefront_settings from anon, authenticated;
grant select on public.storefront_settings to anon, authenticated;
