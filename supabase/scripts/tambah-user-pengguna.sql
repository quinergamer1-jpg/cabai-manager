-- Script untuk menambahkan user baru ke tabel pengguna
-- Supabase SQL Editor
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Ganti nilai di bagian yang ditandai -- GANTI INI
-- 4. Jalankan (Run)

-- =====================================================
-- KONFIGURASI (GANTI NILAI DI SINI)
-- =====================================================

-- Email user baru (yang sudah dibuat di Authentication)
SET @email_user = 'email@contoh.com';  -- GANTI INI

-- Peran yang ingin diberikan
-- Pilihan: 'pengelola', 'pengganti', 'karyawan'
SET @peran_user = 'pengelola';  -- GANTI INI

-- =====================================================
-- SCRIPT (JANGAN DIUBAH)
-- =====================================================

-- 1. Cari user di tabel auth.users berdasarkan email
DO $$
DECLARE
  v_auth_id uuid;
  v_peran text := @peran_user;
  v_email text := @email_user;
BEGIN
  SELECT id INTO v_auth_id
  FROM auth.users
  WHERE email = v_email;

  IF v_auth_id IS NULL THEN
    RAISE EXCEPTION 'User dengan email % tidak ditemukan di Authentication. Buat user di Authentication dulu.', v_email;
  END IF;

  -- 2. Cek apakah user sudah ada di tabel pengguna
  IF EXISTS (SELECT 1 FROM pengguna WHERE auth_id = v_auth_id) THEN
    RAISE NOTICE 'User dengan email % sudah ada di tabel pengguna. Memperbarui peran jika berbeda.', v_email;
    
    -- Update peran jika berbeda
    UPDATE pengguna
    SET peran = v_peran,
        aktif = true,
        updated_at = now()
    WHERE auth_id = v_auth_id;
  ELSE
    -- 3. Tambah user baru ke tabel pengguna
    INSERT INTO pengguna (auth_id, peran, aktif, created_at, updated_at)
    VALUES (v_auth_id, v_peran, true, now(), now());
    
    RAISE NOTICE 'User % berhasil ditambahkan ke tabel pengguna dengan peran %', v_email, v_peran;
  END IF;
END $$;

-- 4. Verifikasi hasil
SELECT 
  p.id,
  p.auth_id,
  au.email,
  p.peran,
  p.aktif,
  p.created_at
FROM pengguna p
JOIN auth.users au ON p.auth_id = au.id
WHERE au.email = @email_user;
