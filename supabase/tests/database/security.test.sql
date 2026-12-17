-- Security & behaviour tests for the initial schema. Run with:  npx supabase test db
begin;
-- `supabase test db --remote` signs in with a temporary CLI login role; run as postgres
-- (like the local runner does) so fixtures and pgTAP behave the same everywhere.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(124);

-- ─────────────────────────── blank slate (undone by the final ROLLBACK) ───────────────────────────
-- Until launch the test database also holds real data (decision D21). Empty the tables
-- INSIDE this transaction so the counts below are exact; `rollback` at the end restores
-- everything untouched. (TRUNCATE is transactional in Postgres and fires no audit rows.)
truncate public.staff, public.categories, public.attributes, public.redirects, public.edits, public.site_settings,
  public.contacts, public.inquiries, public.events, public.home_sections, public.menu_items, public.site_content cascade;

-- ─────────────────────────── fixtures (as postgres) ───────────────────────────
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'owner@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'catalog@test.local'),
  ('00000000-0000-0000-0000-000000000003', 'sales@test.local'),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local'),
  ('00000000-0000-0000-0000-000000000005', 'stranger@test.local');

insert into public.staff (auth_user_id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000001', 'Owner', 'owner@test.local', 'owner'),
  ('00000000-0000-0000-0000-000000000002', 'Cat', 'catalog@test.local', 'catalog_manager'),
  ('00000000-0000-0000-0000-000000000003', 'Sal', 'sales@test.local', 'sales_agent'),
  ('00000000-0000-0000-0000-000000000004', 'Vee', 'viewer@test.local', 'viewer');

insert into public.categories (id, name, slug) values
  ('10000000-0000-0000-0000-000000000001', 'Fashion', 'fashion');
insert into public.categories (id, parent_id, name, slug) values
  ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Women', 'women');
insert into public.categories (id, parent_id, name, slug) values
  ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'Suit Materials', 'suit-materials');
insert into public.categories (id, name, slug, status) values
  ('10000000-0000-0000-0000-000000000009', 'Hidden', 'hidden', 'inactive');

insert into public.products (id, name, slug, primary_category_id, price_mode, price_paise, status) values
  ('20000000-0000-0000-0000-000000000001', 'Lace Set', 'lace-set', '10000000-0000-0000-0000-000000000003', 'show', 49900, 'active'),
  ('20000000-0000-0000-0000-000000000002', 'Secret Price', 'secret-price', '10000000-0000-0000-0000-000000000003', 'hidden', 99900, 'active'),
  ('20000000-0000-0000-0000-000000000003', 'Draft', 'draft-item', '10000000-0000-0000-0000-000000000003', 'show', 100, 'draft'),
  ('20000000-0000-0000-0000-000000000004', 'In Hidden Cat', 'in-hidden-cat', '10000000-0000-0000-0000-000000000009', 'show', 100, 'active'),
  ('20000000-0000-0000-0000-000000000005', 'Future', 'future-item', '10000000-0000-0000-0000-000000000003', 'show', 100, 'active');
update public.products set publish_at = now() + interval '1 day' where slug = 'future-item';

insert into public.product_sourcing (product_id, source_type, source_name, cost_price_paise)
values ('20000000-0000-0000-0000-000000000001', 'local_shop', 'Chandni Chowk supplier', 20000);
-- D37: source price + margin (our price = products.price_paise)
insert into public.product_pricing (product_id, source_price_paise, margin_percent)
values ('20000000-0000-0000-0000-000000000001', 41600, 20);

insert into public.site_settings (key, value) values
  ('inquiry.whatsapp_default', '"+917984286922"'), ('internal.secret_note', '"staff only"');

insert into public.inquiries (product_id, phone_e164, name) values
  ('20000000-0000-0000-0000-000000000001', '+919812345678', 'Riya');

-- Home page sections (D35): a hero, a visible product row (1 live, 1 draft, 1 in a hidden category), a hidden quote.
insert into public.home_sections (id, type, sort_order, is_visible, content) values
  ('30000000-0000-0000-0000-000000000001', 'hero', 0, true, '{"line1":"Hello"}'),
  ('30000000-0000-0000-0000-000000000002', 'products', 1, true, '{"heading":"Loved","source":"picked"}'),
  ('30000000-0000-0000-0000-000000000003', 'quote', 2, false, '{"quote":"Secret draft"}');
insert into public.home_section_items (section_id, product_id, sort_order) values
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 0),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 1),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000004', 2);

-- Header menu + footer (D39): a live category, a hidden category, a link, a switched-off link.
insert into public.menu_items (menu, kind, category_id, label, href, is_visible, sort_order) values
  ('header', 'category', '10000000-0000-0000-0000-000000000001', null, null, true, 0),
  ('header', 'category', '10000000-0000-0000-0000-000000000009', null, null, true, 1),
  ('header', 'link', null, 'About', '/about', true, 2),
  ('header', 'link', null, 'Draft link', '/secret', false, 3);
insert into public.site_content (key, content) values ('footer', '{"heading":"Hello"}');

-- ─────────────────────────── data integrity ───────────────────────────
select throws_ok($$insert into public.menu_items (menu, kind, label, href) values ('header', 'link', 'x', 'javascript:alert(1)')$$,
  '23514', null, 'menu links cannot be javascript: addresses');
select throws_ok($$insert into public.menu_items (menu, kind, label, href) values ('header', 'link', 'x', '//evil.example')$$,
  '23514', null, 'menu links cannot be protocol-relative addresses');
select throws_ok($$insert into public.menu_items (menu, kind) values ('header', 'category')$$,
  '23514', null, 'a category link needs a category');
select throws_ok($$insert into public.site_content (key, content) values ('anything', '{}')$$,
  '23514', null, 'site content only has known blocks');
select is((select path from public.categories where slug = 'suit-materials'),
  'fashion/women/suit-materials', 'category path is computed from ancestors');

select is((select count(*)::int from public.product_categories where product_id = '20000000-0000-0000-0000-000000000001'),
  1, 'primary category is auto-added to product_categories');

select throws_ok(
  $$update public.categories set parent_id = '10000000-0000-0000-0000-000000000003' where slug = 'fashion'$$,
  'P0001', 'Moving this category there would create a loop', 'category cycles are rejected');

select throws_ok(
  $$insert into public.products (name, slug, primary_category_id, price_mode) values ('X', 'x-no-price', '10000000-0000-0000-0000-000000000003', 'show')$$,
  '23514', null, 'price is required when price_mode = show');

select throws_ok(
  $$insert into public.products (name, slug, primary_category_id) values ('X', 'Bad Slug!', '10000000-0000-0000-0000-000000000003')$$,
  '23514', null, 'invalid slugs are rejected');

select throws_ok(
  $$update public.categories set inquiry_whatsapp = '98123' where slug = 'fashion'$$,
  '23514', null, 'invalid inquiry WhatsApp numbers are rejected');

select matches((select ref_code from public.inquiries limit 1), '^INQ-[2-9A-HJ-NP-Z]{5}$', 'inquiry gets a readable ref code');

select is((select count(*)::int from public.inquiry_status_history), 1, 'inquiry status history is recorded');

select is((select channel::text from public.inquiries limit 1), 'whatsapp', 'inquiries default to the WhatsApp channel');
select throws_ok(
  $$insert into public.inquiries (product_id, channel, name) values ('20000000-0000-0000-0000-000000000001', 'callback', 'No Phone')$$,
  '23514', null, 'a call-back inquiry must have a phone number');

-- Spam guard (public-website inquiries carry a client_hash). Rows removed again straight after.
insert into public.inquiries (product_id, client_hash)
  select '20000000-0000-0000-0000-000000000001', repeat('a', 64) from generate_series(1, 5);
select throws_ok(
  $$insert into public.inquiries (product_id, client_hash) values ('20000000-0000-0000-0000-000000000001', repeat('a', 64))$$,
  'P0001', 'inquiry_rate_limited', 'a 6th public inquiry from the same network within 10 minutes is refused');
insert into public.inquiries (product_id, client_hash, phone_e164)
  select '20000000-0000-0000-0000-000000000001', repeat(to_hex(n), 64), '+919800000001' from generate_series(11, 13) n;
select throws_ok(
  $$insert into public.inquiries (product_id, client_hash, phone_e164) values ('20000000-0000-0000-0000-000000000001', repeat('f', 64), '+919800000001')$$,
  'P0001', 'inquiry_rate_limited', 'a 4th public inquiry for the same mobile within an hour is refused');
select lives_ok(
  $$insert into public.inquiries (product_id, phone_e164) values ('20000000-0000-0000-0000-000000000001', '+919800000001')$$,
  'inquiries without a client hash (not from the website) skip the spam guard');
select throws_ok(
  $$insert into public.inquiries (product_id, name) values ('20000000-0000-0000-0000-000000000001', e'Bad\u0007Name')$$,
  '23514', null, 'names with control characters are refused');
delete from public.inquiries where client_hash is not null or phone_e164 = '+919800000001';

-- ─────────────────────────── server role privileges (explicit, not default) ───────────────────────────
select ok(has_table_privilege('service_role', 'public.staff', 'select, insert, update'), 'service_role can manage staff');
select ok(has_table_privilege('service_role', 'public.inquiries', 'insert'), 'service_role can insert inquiries');
select ok(has_sequence_privilege('service_role', 'public.events_id_seq', 'usage'), 'service_role can use event id sequence');

-- D38: "page" is reserved for /c/<path>/page/<n>.
select throws_ok($$insert into public.categories (name, slug) values ('Page', 'page')$$, '23514', null,
  'a category cannot use the reserved web address "page"');

-- ─────────────────────────── anon (the public internet) ───────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok('select * from public.products', '42501', null, 'anon cannot read products table');
select throws_ok('select * from public.product_sourcing', '42501', null, 'anon cannot read sourcing');
select throws_ok('select * from public.product_pricing', '42501', null, 'anon cannot read source price / margin');
select throws_ok('select * from public.category_pricing', '42501', null, 'anon cannot read category margins');
select throws_ok($$select public.apply_category_margin('10000000-0000-0000-0000-000000000001', 10, 'x')$$, '42501', null,
  'anon cannot change a category margin');
select throws_ok('select * from public.inquiries', '42501', null, 'anon cannot read inquiries');
select throws_ok('select * from public.contacts', '42501', null, 'anon cannot read contacts');
select throws_ok('select * from public.staff', '42501', null, 'anon cannot read staff');
select throws_ok($$insert into public.inquiries (name) values ('spam')$$, '42501', null, 'anon cannot insert inquiries directly');
select throws_ok($$insert into public.events (type) values ('page_view')$$, '42501', null, 'anon cannot insert events directly');

select is((select count(*)::int from public.storefront_categories), 3, 'storefront shows only active category tree');
select results_eq(
  'select slug from public.storefront_products order by slug',
  $$values ('lace-set'::text), ('secret-price'::text)$$,
  'storefront hides draft, future, and hidden-category products');
select is((select price_paise from public.storefront_products where slug = 'lace-set'), 49900::bigint, 'shown price is visible');
select is((select price_paise from public.storefront_products where slug = 'secret-price'), null::bigint, 'hidden price is NULL for the public');
select hasnt_column('public', 'storefront_products', 'status', 'storefront view has no internal status column');
-- D38: one page of a category (whole Fashion tree incl. the hidden category), newest first.
select is((select count(*)::int from public.storefront_category_page(array[
    '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000009']::uuid[], 24, 0)),
  2, 'category page lists only live products');
select is((select max(total)::int from public.storefront_category_page(array['10000000-0000-0000-0000-000000000003']::uuid[], 1, 0)),
  2, 'category page reports the full total, not just the page');
select is((select count(*)::int from public.storefront_category_page(array['10000000-0000-0000-0000-000000000003']::uuid[], 1, 1)),
  1, 'category page respects limit + offset');
select throws_ok('select * from public.menu_items', '42501', null, 'anon cannot read the menu table');
select throws_ok('select * from public.site_content', '42501', null, 'anon cannot read the site content table');
select results_eq($$select label, href from public.storefront_menu_items where menu = 'header' order by sort_order$$,
  $$values ('Fashion'::text, '/c/fashion'::text), ('About', '/about')$$,
  'public header menu: live links only (hidden category + switched-off link left out)');
select is((select content->>'heading' from public.storefront_site_content where key = 'footer'), 'Hello', 'public can read the footer words');
select throws_ok('select * from public.site_settings', '42501', null, 'anon cannot read the settings table');
select results_eq('select key from public.storefront_settings', $$values ('inquiry.whatsapp_default'::text)$$,
  'public settings view exposes only the WhatsApp default');
select throws_ok('select * from public.home_sections', '42501', null, 'anon cannot read the home sections table');
select throws_ok($$insert into public.home_sections (type) values ('quote')$$, '42501', null, 'anon cannot add home sections');
select is((select count(*)::int from public.storefront_home_sections), 2, 'public home view shows only visible sections');
select results_eq('select product_id from public.storefront_home_section_items',
  $$values ('20000000-0000-0000-0000-000000000001'::uuid)$$, 'public home items show only live products');

-- ─────────────────────────── authenticated non-staff ───────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select is((select count(*)::int from public.products), 0, 'signed-in non-staff sees no products in base table');
select is((select count(*)::int from public.staff), 0, 'signed-in non-staff sees no staff');

-- ─────────────────────────── viewer ───────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select is((select count(*)::int from public.products), 5, 'viewer can read catalog');
select is((select count(*)::int from public.product_sourcing), 0, 'viewer cannot see sourcing');
select is((select count(*)::int from public.product_pricing), 0, 'viewer cannot see source price / margin');
select results_eq($$with u as (update public.product_pricing set margin_percent = 1 returning 1) select count(*)::int from u$$,
  $$values (0)$$, 'viewer cannot change a margin (0 rows changed)');
select throws_ok($$select public.apply_category_margin('10000000-0000-0000-0000-000000000001', 10, 'x')$$, '42501', null,
  'viewer cannot change a category margin');
select is((select count(*)::int from public.inquiries), 0, 'viewer cannot see inquiries');
select throws_ok($$insert into public.inquiry_notes (inquiry_id, body) values (gen_random_uuid(), 'x')$$, '42501', null, 'viewer cannot add inquiry notes');
select results_eq($$with u as (update public.products set name = 'hack' where slug = 'lace-set' returning 1) select count(*)::int from u$$,
  $$values (0)$$, 'viewer cannot edit products (0 rows changed)');
select results_eq($$with u as (update public.home_sections set is_visible = false returning 1) select count(*)::int from u$$,
  $$values (0)$$, 'viewer cannot edit home sections (0 rows changed)');
select throws_ok($$select public.set_home_section_items('30000000-0000-0000-0000-000000000002', array['20000000-0000-0000-0000-000000000001'::uuid], null)$$,
  '42501', null, 'viewer cannot change a section''s products');
select is((select count(*)::int from public.menu_items), 4, 'viewer can read the menus');
select throws_ok($$insert into public.menu_items (menu, kind, label, href) values ('header', 'link', 'x', '/x')$$,
  '42501', null, 'viewer cannot add menu links');

-- ─────────────────────────── sales agent ───────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.inquiries), 1, 'sales agent can read inquiries');
select is((select count(*)::int from public.product_sourcing), 0, 'sales agent cannot see sourcing');
select is((select count(*)::int from public.product_pricing), 0, 'sales agent cannot see source price / margin');
select throws_ok($$insert into public.product_pricing (product_id, source_price_paise) values ('20000000-0000-0000-0000-000000000002', 1)$$,
  '42501', null, 'sales agent cannot add pricing');
select is((select count(*)::int from public.category_margin_changes('10000000-0000-0000-0000-000000000001', 10)), 0,
  'sales agent cannot preview category margins (sees no products)');
select throws_ok($$insert into public.category_pricing (category_id, margin_percent) values ('10000000-0000-0000-0000-000000000001', 1)$$,
  '42501', null, 'sales agent cannot set a category margin');
select lives_ok($$insert into public.inquiry_notes (inquiry_id, body) select id, 'Called, will visit Saturday' from public.inquiries limit 1$$,
  'sales agent can add an inquiry note');
select is((select s.full_name from public.inquiry_notes n join public.staff_directory s on s.id = n.staff_id), 'Sal',
  'a note is signed with the writer (name visible via staff_directory)');
select throws_ok($$insert into public.inquiry_notes (inquiry_id, body, staff_id)
  select i.id, 'pretending', (select id from public.staff_directory where full_name = 'Owner') from public.inquiries i$$,
  '42501', null, 'a note cannot be written in someone else''s name');
select throws_ok($$update public.inquiry_notes set body = 'edited'$$, '42501', null, 'notes cannot be edited');
select lives_ok($$update public.inquiries set status = 'contacted'$$, 'sales agent can change inquiry status');
select results_eq($$with d as (delete from public.inquiries returning 1) select count(*)::int from d$$,
  $$values (0)$$, 'sales agent cannot delete inquiries (0 rows)');
select results_eq($$with d as (delete from public.home_sections where type = 'quote' returning 1) select count(*)::int from d$$,
  $$values (0)$$, 'sales agent cannot delete home sections (0 rows)');
select is((select s.full_name from public.inquiry_status_history h join public.staff_directory s on s.id = h.changed_by where h.to_status = 'contacted'),
  'Sal', 'status change records who made it');
-- Orders vs inquiries (D34): each type has its own statuses; inquiry → order is one way.
select is((select intent::text from public.inquiries limit 1), 'inquiry', 'rows default to the inquiry type');
select throws_ok($$update public.inquiries set status = 'shipped'$$, '23514', null, 'an inquiry cannot get an order-only status');
select lives_ok($$update public.inquiries set intent = 'order', status = 'confirmed'$$, 'sales agent can switch an inquiry to an order');
select ok((select switched_to_order_at is not null from public.inquiries limit 1), 'the switch time is stamped');
select is((select s.full_name from public.inquiry_status_history h join public.staff_directory s on s.id = h.changed_by where h.switched_to_order),
  'Sal', 'the switch is in the history with who did it');
select throws_ok($$update public.inquiries set status = 'contacted'$$, '23514', null, 'an order cannot get an inquiry-only status');
select throws_ok($$update public.inquiries set intent = 'inquiry', status = 'new'$$, 'P0001', 'order_cannot_become_inquiry', 'an order cannot turn back into an inquiry');

-- ─────────────────────────── catalog manager ───────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.product_sourcing), 1, 'catalog manager can see sourcing');
select is((select margin_percent from public.product_pricing), 20.00::numeric, 'catalog manager can see source price / margin');
select lives_ok($$insert into public.product_pricing (product_id) values ('20000000-0000-0000-0000-000000000002')$$,
  'catalog manager can add pricing (manual price: no source, no margin)');
select throws_ok($$insert into public.product_pricing (product_id, margin_percent) values ('20000000-0000-0000-0000-000000000003', 20)$$,
  '23514', null, 'a margin needs a source price');
select throws_ok($$insert into public.product_pricing (product_id) values ('20000000-0000-0000-0000-000000000001')$$,
  '23505', null, 'one pricing row per product');
select is((select count(*)::int from public.inquiries), 0, 'catalog manager cannot see inquiries');
select lives_ok($$update public.products set slug = 'lace-set-ivory' where slug = 'lace-set'$$, 'catalog manager can rename a product');
select lives_ok($$insert into public.home_sections (type, sort_order, content) values ('quote', 5, '{"quote":"Hi"}')$$,
  'catalog manager can add a home section');
select throws_ok($$delete from public.home_sections where type = 'hero'$$, 'P0001', 'home_hero_cannot_be_deleted', 'the hero section cannot be deleted');
select lives_ok($$select public.set_home_section_items('30000000-0000-0000-0000-000000000002',
  array['20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001']::uuid[], null)$$,
  'catalog manager can replace a section''s products in one step');
select lives_ok($$select public.reorder_home_sections(array['30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001']::uuid[])$$,
  'catalog manager can reorder sections');
select is((select sort_order from public.home_sections where type = 'hero'), 0, 'reordering keeps the hero first');
select throws_ok($$insert into public.home_sections (type) values ('hero')$$, '23505', null, 'there can be only one hero section');
select lives_ok($$insert into public.menu_items (menu, kind, label, href) values ('footer_1', 'link', 'Instagram', 'https://instagram.com/saar')$$,
  'catalog manager can add a menu link');
select is((select to_path from public.redirects where from_path = '/p/lace-set'), '/p/lace-set-ivory', 'renaming a product creates a 301 redirect');

-- ─────────────────────────── audit ───────────────────────────
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select ok(exists (
  select 1 from public.audit_log a join public.staff s on s.id = a.staff_id
  where a.entity_type = 'products' and a.action = 'UPDATE' and s.email = 'catalog@test.local'
), 'product edit is audited with the staff member who made it');
select ok(exists (select 1 from public.audit_log where entity_type = 'product_pricing' and action = 'INSERT' and entity_id is not null),
  'pricing changes are in the history');

-- ─────────────────────────── deleting orders & inquiries (D40) ───────────────────────────
-- A contact with two inquiries; the owner deletes them in two goes.
set local role postgres;
insert into public.contacts (id, phone_e164, name) values ('40000000-0000-0000-0000-000000000001', '+919811111111', 'Test');
insert into public.inquiries (id, product_id, contact_id, phone_e164) values
  ('40000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '+919811111111'),
  ('40000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '+919811111111');
set local role authenticated;
select results_eq($$with d as (delete from public.inquiries where name = 'Riya' or id = '40000000-0000-0000-0000-000000000011' returning 1)
  select count(*)::int from d$$, $$values (2)$$, 'owner can delete several inquiries at once');
select is((select count(*)::int from public.inquiry_notes) + (select count(*)::int from public.inquiry_status_history
  where inquiry_id not in (select id from public.inquiries)), 0, 'their notes and status history are deleted too');
select is((select count(*)::int from public.contacts where id = '40000000-0000-0000-0000-000000000001'), 1,
  'a contact stays while it still has an inquiry');
select lives_ok($$delete from public.inquiries where id = '40000000-0000-0000-0000-000000000012'$$, 'owner deletes the last one');
select is((select count(*)::int from public.contacts where id = '40000000-0000-0000-0000-000000000001'), 0,
  'deleting a contact''s last inquiry removes the contact (name + mobile) too');

-- ─────────────────────────── category margins (D42) ───────────────────────────
-- Fashion › Women › Suit Materials. In Suit Materials: Lace Set follows (source ₹416, has 1 variant price),
-- Future follows (source ₹100, "was" ₹12), Draft has its own margin, Secret Price was typed by hand.
set local role postgres;
insert into public.product_pricing (product_id, source_price_paise, margin_percent, follows_category) values
  ('20000000-0000-0000-0000-000000000003', 10000, 50, false),
  ('20000000-0000-0000-0000-000000000005', 10000, 20, true);
update public.products set compare_at_price_paise = 1200 where id = '20000000-0000-0000-0000-000000000005';
insert into public.product_variants (product_id, options, price_override_paise) values
  ('20000000-0000-0000-0000-000000000001', '{"Size":"XL"}', 60000);
set local role authenticated;
-- (still the owner)
select results_eq($$select kind from public.category_margin_changes('10000000-0000-0000-0000-000000000001', null) order by product_name$$,
  $$values ('own'), ('no_margin'), ('no_margin'), ('no_source')$$, 'no margin anywhere: following products keep their price');
select results_eq($$select product_name, kind, new_price_paise, clears_was, variant_prices
  from public.category_margin_changes('10000000-0000-0000-0000-000000000001', 10) order by product_name$$,
  $$values ('Draft', 'own', null::bigint, false, 0), ('Future', 'change', 11000::bigint, true, 0),
           ('Lace Set', 'change', 46000::bigint, false, 1), ('Secret Price', 'no_source', null::bigint, false, 0)$$,
  'preview: +10% re-prices followers (₹416 → ₹460, rounded to ₹10), skips own margin and typed prices');
select throws_ok($$select public.apply_category_margin('10000000-0000-0000-0000-000000000001', 10, 'old')$$,
  'P0001', 'stale_preview', 'an out-of-date preview is refused');
select is(public.apply_category_margin('10000000-0000-0000-0000-000000000001', 10,
  public.category_margin_fingerprint('10000000-0000-0000-0000-000000000001', 10)), 2, 'applying changes 2 prices');
select results_eq($$select name, price_paise, compare_at_price_paise from public.products
  where primary_category_id = '10000000-0000-0000-0000-000000000003' order by name$$,
  $$values ('Draft', 100::bigint, null::bigint), ('Future', 11000::bigint, null::bigint),
           ('Lace Set', 46000::bigint, null::bigint), ('Secret Price', 99900::bigint, null::bigint)$$,
  'followers re-priced; a "was" price no longer higher is removed; others untouched');
select is((select price_override_paise from public.product_variants where product_id = '20000000-0000-0000-0000-000000000001'),
  60000::bigint, 'variant prices are not touched');
select is((select margin_percent from public.product_pricing where product_id = '20000000-0000-0000-0000-000000000001'),
  10.00::numeric, 'the follower''s stored margin becomes the category''s');
select is((select margin_percent from public.product_pricing where product_id = '20000000-0000-0000-0000-000000000003'),
  50.00::numeric, 'a product''s own margin stays');
select is(public.apply_category_margin('10000000-0000-0000-0000-000000000002', 25,
  public.category_margin_fingerprint('10000000-0000-0000-0000-000000000002', 25)), 2, 'a sub-category can have its own margin');
select is((select price_paise from public.products where id = '20000000-0000-0000-0000-000000000001'), 52000::bigint,
  'products below it use the sub-category''s margin (₹416 + 25% = ₹520)');
select is((select count(*)::int from public.category_margin_changes('10000000-0000-0000-0000-000000000001', 5)), 0,
  'the parent''s change skips a sub-category that has its own margin');
select is(public.apply_category_margin('10000000-0000-0000-0000-000000000002', null,
  public.category_margin_fingerprint('10000000-0000-0000-0000-000000000002', null)), 2, 'clearing it goes back to the parent''s margin');
select is((select price_paise from public.products where id = '20000000-0000-0000-0000-000000000001'), 46000::bigint,
  'back at Fashion''s 10%');
select is((select count(*)::int from public.category_pricing), 1, 'only Fashion keeps a margin row');
select is((select kind from public.category_margin_changes('10000000-0000-0000-0000-000000000001', -100)
  where product_name = 'Lace Set'), 'too_low', 'a margin that makes a shown price ₹0 is skipped');
select throws_ok($$select public.apply_category_margin('10000000-0000-0000-0000-000000000001', 20000, 'x')$$,
  '22003', null, 'margins above 10000% are refused');
select ok(exists (select 1 from public.audit_log where entity_type = 'category_pricing' and action = 'INSERT'),
  'category margin changes are in the history');

select * from finish();
rollback;
