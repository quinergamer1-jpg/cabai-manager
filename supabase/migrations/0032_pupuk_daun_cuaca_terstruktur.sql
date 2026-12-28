-- Migration: 0032_pupuk_daun_cuaca_terstruktur.sql
-- Tujuan: jenis aplikasi pupuk_daun (foliar) + kolom cuaca terstruktur
-- di pengamatan agar bisa disinkronkan ke form aktivitas.
--
-- CARA PAKAI: SQL Editor, setelah 0031.

-- 1. aplikasi: tambah jenis pupuk_daun
alter table aplikasi
  drop constraint if exists aplikasi_jenis_check;
alter table aplikasi
  add constraint aplikasi_jenis_check
  check (jenis in (
    'pupuk_dasar','pupuk_susulan','pupuk_daun','kocor','semprot',
    'penyiraman','pemangkasan','penyiangan','penanaman'
  ));

-- 2. pengamatan: kolom cuaca terstruktur (cerah/mendung/hujan/angin_kencang)
alter table pengamatan
  add column if not exists cuaca text
  check (cuaca is null or cuaca in ('cerah','mendung','hujan','angin_kencang'));
