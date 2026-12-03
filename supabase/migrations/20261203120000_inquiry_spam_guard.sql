-- Spam limits enforced INSIDE the database (decision D31).
--
-- The app already counts recent inquiries before saving one, but 50 requests fired at the
-- same moment would all see "0 so far" and all be saved. This trigger re-checks the limits
-- while holding a lock, so concurrent public inquiries are checked one after another.
-- Only inquiries from the public website carry a client_hash, so staff-made rows are untouched.
-- Limits (keep in sync with LIMITS in src/lib/inquiries/create.ts):
--   · same visitor network: 5 per 10 minutes   · same mobile number: 3 per hour
--   · whole site: 100 per 10 minutes (a flood stops here instead of filling the free database)

create function private.inquiry_spam_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.client_hash is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('saar:public-inquiry'));

  if (select count(*) from public.inquiries
      where client_hash is not null and created_at > now() - interval '10 minutes') >= 100 then
    raise exception 'inquiry_site_busy' using errcode = 'P0001';
  end if;
  if (select count(*) from public.inquiries
      where client_hash = new.client_hash and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'inquiry_rate_limited' using errcode = 'P0001';
  end if;
  if new.phone_e164 is not null and (select count(*) from public.inquiries
      where phone_e164 = new.phone_e164 and created_at > now() - interval '60 minutes') >= 3 then
    raise exception 'inquiry_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke all on function private.inquiry_spam_guard() from public, anon, authenticated;

create trigger inquiries_spam_guard
  before insert on public.inquiries
  for each row execute function private.inquiry_spam_guard();

-- Partial index for the site-wide count.
create index inquiries_public_recent_idx on public.inquiries (created_at desc) where client_hash is not null;

-- Tidy-input rules the app already applies; the database now refuses anything else too.
-- (NOT VALID: applies to new and changed rows; existing rows are left as they are.)
alter table public.inquiries
  add constraint inquiries_source_path_len check (source_path is null or length(source_path) <= 300) not valid,
  add constraint inquiries_name_clean check (name is null or name !~ '[[:cntrl:]]') not valid;
