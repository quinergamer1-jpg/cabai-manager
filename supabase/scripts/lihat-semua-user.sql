-- Script untuk melihat semua user di tabel pengguna
-- Supabase SQL Editor
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run)

-- Tampilkan semua user di tabel pengguna
SELECT
  p.id AS pengguna_id,
  p.auth_id AS auth_id,
  au.email AS email,
  au.created_at AS auth_created_at,
  p.peran,
  p.aktif,
  p.created_at AS pengguna_created_at,
  p.updated_at
FROM pengguna p
JOIN auth.users au ON p.auth_id = au.id
ORDER BY p.created_at DESC;

-- Tampilkan user di auth.users yang BELUM ada di tabel pengguna
SELECT
  au.id AS auth_id,
  au.email AS email,
  au.created_at AS auth_created_at,
  'BELUM ADA DI TABEL PENGGUNA' AS status
FROM auth.users au
WHERE au.id NOT IN (SELECT auth_id FROM pengguna)
ORDER BY au.created_at DESC;
