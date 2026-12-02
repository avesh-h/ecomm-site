-- Phase 3 · Part B — inquiries from the product page (decision D28).
-- The visitor chooses "Continue on WhatsApp" or "Request a call back"; both are saved.
-- Inserts come ONLY from the server (secret key) after validation + spam checks;
-- the public still has no direct access to this table.

create type public.inquiry_channel as enum ('whatsapp', 'callback');

alter table public.inquiries
  add column channel public.inquiry_channel not null default 'whatsapp',
  -- the WhatsApp number the visitor was sent to (product → category → site default)
  add column whatsapp_to text check (whatsapp_to is null or private.is_e164(whatsapp_to)),
  -- copies, so an inquiry still reads correctly if the product is renamed or deleted
  add column product_name text check (product_name is null or length(product_name) <= 160),
  add column variant_label text check (variant_label is null or length(variant_label) <= 200),
  -- salted hash of the visitor's network address, ONLY for rate limiting (no raw IP stored)
  add column client_hash text check (client_hash is null or client_hash ~ '^[0-9a-f]{64}$'),
  add constraint inquiries_callback_needs_phone check (channel <> 'callback' or phone_e164 is not null);

create index inquiries_client_recent_idx on public.inquiries (client_hash, created_at desc);
create index inquiries_phone_recent_idx on public.inquiries (phone_e164, created_at desc);
create index inquiries_created_idx on public.inquiries (created_at desc);
