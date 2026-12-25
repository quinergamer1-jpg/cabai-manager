-- Migration: Nomor HP untuk investor & pekerja (tujuan kirim link via WhatsApp)
-- Nomor disimpan apa adanya sebagai text (hanya digit/format bebas).
-- CATATAN: ini data kontak, BUKAN NIK/nomor rekening — tetap tidak disimpan
-- nomor rekening sesuai aturan proyek.
--
-- CARA PAKAI: SQL Editor, setelah 0010.

alter table investor add column if not exists no_hp text;
alter table pekerja  add column if not exists no_hp text;
