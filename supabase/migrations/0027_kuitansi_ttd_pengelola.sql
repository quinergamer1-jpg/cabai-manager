-- Migration: Tanda tangan pengelola pada kuitansi
--
-- Kuitansi selama ini hanya ditandatangani investor (ttd_oleh/ttd_at).
-- Ditambah kolom TTD pengelola supaya kuitansi lengkap dua pihak:
-- investor membuktikan penerimaan, pengelola membuktikan penyerahan.
--
-- CARA PAKAI: SQL Editor, setelah 0026.

alter table kuitansi
  add column if not exists ttd_pengelola_oleh text,
  add column if not exists ttd_pengelola_at   timestamptz;
