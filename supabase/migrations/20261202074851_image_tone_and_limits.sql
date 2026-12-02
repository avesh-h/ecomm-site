-- Photo quality & performance (step 2.4b):
--   1. Store each photo's main colour ("tone"), shown on the website while the photo loads.
--   2. Storage safety net: the photo bucket now accepts only WebP files of at most 300 KB.
--      (The admin already resizes photos in the browser: 600 px ≤ 120 KB, 1200 px ≤ 300 KB.)

alter table public.product_images
  add column tone text check (tone is null or tone ~ '^#[0-9a-f]{6}$');
alter table public.categories
  add column image_tone text check (image_tone is null or image_tone ~ '^#[0-9a-f]{6}$');

-- Public views: same columns as before, plus the new colour at the end
-- (CREATE OR REPLACE keeps the existing grants).
create or replace view public.storefront_categories with (security_invoker = false) as
with recursive visible as (
  select c.* from public.categories c where c.parent_id is null and c.status = 'active'
  union all
  select c.* from public.categories c join visible v on c.parent_id = v.id where c.status = 'active'
)
select id, parent_id, name, slug, path, depth, description, image_path, sort_order,
       seo_title, seo_description, og_image_path, updated_at, image_tone
from visible;

create or replace view public.storefront_product_images with (security_invoker = false) as
select i.id, i.product_id, i.variant_id, i.storage_path, i.widths, i.width, i.height, i.alt, i.sort_order, i.tone
from public.product_images i
where exists (select 1 from public.storefront_products p where p.id = i.product_id);

update storage.buckets
set file_size_limit = 307200,                 -- 300 KB
    allowed_mime_types = array['image/webp']
where id = 'product-images';
