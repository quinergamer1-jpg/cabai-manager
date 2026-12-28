-- Migration: 0033_penaburan_target_kegiatan.sql
-- Tujuan: jenis aplikasi penaburan (tabur: dolomit, kapur, ZA),
-- kolom target serangan hama/penyakit, dan kolom kegiatan pada
-- pengeluaran agar biaya operasional (kopi/rokok/makan/BBM/upah)
-- terikat ke aktivitasnya untuk laporan investor.
--
-- CARA PAKAI: SQL Editor, setelah 0032.

-- 1. aplikasi: jenis penaburan + target serangan
alter table aplikasi
  drop constraint if exists aplikasi_jenis_check;
alter table aplikasi
  add constraint aplikasi_jenis_check
  check (jenis in (
    'pupuk_dasar','pupuk_susulan','pupuk_daun','kocor','semprot','penaburan',
    'penyiraman','pemangkasan','penyiangan','penanaman'
  ));
alter table aplikasi
  add column if not exists target_serangan text;

-- 2. pengeluaran: kolom kegiatan (konteks aktivitas)
alter table pengeluaran
  add column if not exists kegiatan text;
create index if not exists idx_pengeluaran_kegiatan
  on pengeluaran (siklus_id, kegiatan);
