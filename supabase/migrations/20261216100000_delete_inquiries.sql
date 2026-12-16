-- D40: Owner and Admin can delete orders & inquiries (e.g. test ones), one or many at once.
-- Sales agents and viewers cannot. Notes and status history go with them (on delete cascade).
-- The audit log keeps a record of each deletion, like every other staff change.

grant delete on public.inquiries to authenticated;

create policy "owner and admin can delete inquiries" on public.inquiries for delete to authenticated
  using ((select private.has_role('owner', 'admin')));

-- When a contact's last inquiry is deleted, delete the contact (name + mobile) too, so test
-- numbers don't linger. Runs as the table owner because staff have no delete right on contacts.
create function private.inquiries_drop_orphan_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.contact_id is not null
     and not exists (select 1 from public.inquiries where contact_id = old.contact_id) then
    delete from public.contacts where id = old.contact_id;
  end if;
  return null;
end $$;

create trigger inquiries_drop_orphan_contact after delete on public.inquiries
  for each row execute function private.inquiries_drop_orphan_contact();
