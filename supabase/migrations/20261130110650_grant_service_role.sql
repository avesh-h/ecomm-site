-- =====================================================================================
-- Grant the SERVER role (service_role = secret key) explicit access to app tables.
--
-- The project was created with "Grant API access to new tables automatically" OFF, so no
-- role — not even service_role — receives table privileges by default. The initial schema
-- granted anon/authenticated explicitly but relied on defaults for service_role, which
-- exist locally but NOT on the hosted project. Server-side code (owner setup, login
-- bookkeeping, inquiry/event inserts) needs these grants.
--
-- anon/authenticated are unchanged: still only what the initial schema granted.
-- service_role is only ever used on the server (never shipped to browsers).
-- =====================================================================================

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Tables/sequences created by future migrations get the same server access automatically.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
