-- Migration: Jumlah tanaman mati pada pengamatan
-- Tujuan: pencatatan kematian tanaman terstruktur (bukan teks bebas),
-- agar bisa dijumlahkan dan ditampilkan di laporan/link investor.
--
-- CARA PAKAI: SQL Editor, setelah 0014.

alter table pengamatan
  add column if not exists jumlah_mati integer;

alter table pengamatan
  drop constraint if exists pengamatan_jumlah_mati_check;

alter table pengamatan
  add constraint pengamatan_jumlah_mati_check
  check (jumlah_mati is null or jumlah_mati >= 0);
