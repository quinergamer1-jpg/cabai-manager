-- Migration: target hasil per petak + jenis aktivitas pembersihan & pascapanen
-- 1. petak.target_kg: target panen per petak (opsional). Saran default diisi
--    aplikasi dari realisasi petak bernama sama di siklus sebelumnya.
alter table petak
  add column if not exists target_kg bigint
  check (target_kg is null or target_kg > 0);

-- 2. aplikasi.jenis: tambah pembersihan (pra-tanam, herbisida) & pascapanen
--    (sortir/packing). Keduanya memakai kolom existing (volume_air_liter untuk
--    larutan herbisida, jumlah_habis untuk kg disortir).
alter table aplikasi
  drop constraint if exists aplikasi_jenis_check;
alter table aplikasi
  add constraint aplikasi_jenis_check
  check (jenis in (
    'pupuk_dasar','pupuk_susulan','pupuk_daun','kocor','semprot','penaburan',
    'penyiraman','pemangkasan','penyiangan','penanaman',
    'pembersihan','pascapanen'
  ));
