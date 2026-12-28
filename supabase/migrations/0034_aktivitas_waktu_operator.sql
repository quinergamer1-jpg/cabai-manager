-- Migration: 0034_aktivitas_waktu_operator.sql
-- Tujuan: rapikan atribusi aktivitas — siapa yang mengerjakan & jam berapa.
--
--  1. aplikasi.pekerja_ids uuid[] : daftar pekerja yang melakukan aktivitas
--     (sebelumnya hanya ada di teks catatan & absensi; operator_id menunjuk
--     ke tabel pengguna sehingga tidak bisa dipakai untuk pekerja).
--  2. aplikasi.waktu time         : jam kegiatan (opsional, WIB).
--
-- Ledger tetap append-only: kolom baru hanya diisi saat insert.

alter table aplikasi
  add column if not exists pekerja_ids uuid[];

alter table aplikasi
  add column if not exists waktu time;
