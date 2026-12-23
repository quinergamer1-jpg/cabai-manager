-- 0002_grants.sql
-- Berikan hak akses tabel di schema public ke peran authenticated.
-- Keamanan baris tetap dikontrol ketat oleh RLS di 0001_init.sql.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
