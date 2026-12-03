-- Phase 3 · Part C — Admin → Inquiries.
--  1. A notes timeline per inquiry: who wrote what, when. Notes are never edited or deleted,
--     so the history stays honest (mistakes are corrected with a new note).
--  2. A tiny staff directory (id + name only) so every inquiry-handling role can see WHO changed
--     a status or wrote a note. (The staff table itself stays private: own row only, or owner/admin.)

create table public.inquiry_notes (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries (id) on delete cascade,
  staff_id uuid default private.current_staff_id() references public.staff (id) on delete set null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index inquiry_notes_inquiry_idx on public.inquiry_notes (inquiry_id, created_at);

alter table public.inquiry_notes enable row level security;
grant select, insert on public.inquiry_notes to authenticated;
grant select, insert, update, delete on public.inquiry_notes to service_role;

create policy "sales roles can read inquiry notes" on public.inquiry_notes for select to authenticated
  using ((select private.has_role('owner', 'admin', 'sales_agent')));
-- A note is always written as yourself.
create policy "sales roles can add inquiry notes as themselves" on public.inquiry_notes for insert to authenticated
  with check ((select private.has_role('owner', 'admin', 'sales_agent')) and staff_id = (select private.current_staff_id()));

create trigger inquiry_notes_audit after insert or update or delete on public.inquiry_notes
  for each row execute function private.audit();

-- Staff names for timelines. Runs as the view owner; returns rows only to active staff.
create view public.staff_directory with (security_invoker = false) as
  select s.id, s.full_name from public.staff s where (select private.is_staff());
revoke all on public.staff_directory from anon, public;
grant select on public.staff_directory to authenticated, service_role;
