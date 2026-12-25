-- Migration: Izinkan pencatatan aksi non-perubahan data (generate dokumen)
-- ke audit_log, mis. cetak PDF kuitansi/berita acara/laporan.
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run)

-- 1. Perluas nilai aksi yang diizinkan
alter table audit_log drop constraint if exists audit_log_aksi_check;
alter table audit_log add constraint audit_log_aksi_check
  check (aksi in ('create','update','soft_delete','kunci','ganti_peran','koreksi','generate','lihat'));

-- 2. Izinkan pengelola INSERT langsung ke audit_log
--    (sebelumnya hanya bisa lewat trigger security definer)
create policy pengelola_insert_audit on audit_log
  for insert with check (is_pengelola());
