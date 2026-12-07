-- Orders vs inquiries (decision D34), part 1 of 2: the four order-only statuses.
-- Kept in its own file because Postgres can't use a new enum value in the same
-- transaction that adds it (part 2 uses them in a check rule).
alter type public.inquiry_status add value if not exists 'confirmed';
alter type public.inquiry_status add value if not exists 'shipped';
alter type public.inquiry_status add value if not exists 'delivered';
alter type public.inquiry_status add value if not exists 'cancelled';
