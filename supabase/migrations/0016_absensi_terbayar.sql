-- Migration: Pelunasan parsial upah per catatan absensi
-- Tujuan: satu catatan absensi bisa dibayar sebagian (mis. upah Rp50.000,
-- bayar Rp30.000 dulu). Kolom `terbayar` mencatat akumulasi pembayaran;
-- status_bayar tetap 'belum' sampai terbayar >= upah, lalu 'lunas'.
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run) — setelah 0007
--
-- CATATAN: sampai migrasi ini dijalankan, form slip pembayaran dengan
-- jumlah parsial akan error (kolom terbayar belum ada).

-- =========================================================
-- 1. Kolom terbayar di absensi
-- =========================================================
alter table absensi
  add column if not exists terbayar bigint not null default 0;

alter table absensi
  drop constraint if exists absensi_terbayar_check;
alter table absensi
  add constraint absensi_terbayar_check check (terbayar >= 0);

-- Backfill: catatan yang sudah lunas dianggap sudah terbayar penuh
update absensi
   set terbayar = upah
 where status_bayar = 'lunas'
   and terbayar = 0;
