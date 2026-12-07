-- Orders vs inquiries (decision D34), part 2 of 2.
--
-- The product page now has two buttons: "Place order" and "Ask a question". Both create a row
-- in public.inquiries; `intent` says which button the visitor pressed. Each type has its own
-- status steps:
--   inquiry: new → contacted → negotiating → converted ("Completed") / lost / spam
--   order:   new → confirmed → shipped → delivered / cancelled / spam
-- Staff can switch an inquiry to an order (one way only). The switch is written to the
-- status history so the timeline shows "Switched to order".

create type public.inquiry_intent as enum ('inquiry', 'order');

alter table public.inquiries
  add column intent public.inquiry_intent not null default 'inquiry',
  add column switched_to_order_at timestamptz;

-- A status must belong to the row's type ("new" and "spam" belong to both).
alter table public.inquiries
  add constraint inquiries_status_fits_intent check (
    status in ('new', 'spam')
    or (intent = 'inquiry' and status in ('contacted', 'negotiating', 'converted', 'lost'))
    or (intent = 'order' and status in ('confirmed', 'shipped', 'delivered', 'cancelled'))
  );

create index inquiries_intent_idx on public.inquiries (intent, status, created_at desc);

-- One way only: an order can never turn back into an inquiry. Switching stamps the time.
create function private.inquiries_intent_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.intent = 'order' and new.intent = 'inquiry' then
    raise exception 'order_cannot_become_inquiry' using errcode = 'P0001';
  end if;
  if old.intent = 'inquiry' and new.intent = 'order' then
    new.switched_to_order_at := now();
  else
    new.switched_to_order_at := old.switched_to_order_at; -- can't be faked
  end if;
  return new;
end $$;

revoke all on function private.inquiries_intent_guard() from public, anon, authenticated;

create trigger inquiries_intent_guard
  before update on public.inquiries
  for each row execute function private.inquiries_intent_guard();

-- History: remember the switch, and record a history row even if only the type changed.
alter table public.inquiry_status_history
  add column switched_to_order boolean not null default false;

create or replace function private.inquiries_track_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  switched boolean := tg_op = 'UPDATE' and old.intent = 'inquiry' and new.intent = 'order';
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status or switched then
    insert into public.inquiry_status_history (inquiry_id, from_status, to_status, changed_by, switched_to_order)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, private.current_staff_id(), switched);
  end if;
  return null;
end $$;

drop trigger inquiries_track_status on public.inquiries;
create trigger inquiries_track_status
  after insert or update of status, intent on public.inquiries
  for each row execute function private.inquiries_track_status();
