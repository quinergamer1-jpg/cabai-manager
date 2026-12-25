-- VERSI SEDERHANA: Tambah user ke tabel pengguna
-- Supabase SQL Editor
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Ganti email@contoh.com dengan email user yang sudah ada di Authentication
-- 3. Ganti 'pengelola' dengan peran yang diinginkan (pengelola/pengganti/karyawan)
-- 4. Jalankan (Run)

-- ============================================
-- GANTI EMAIL, NAMA, DAN PERAN DI SINI
-- ============================================
DO $$
DECLARE
  v_email text := 'rafs@rafs.co';     -- Email user baru
  v_nama text := 'Rafs';              -- Nama user (wajib diisi)
  v_peran text := 'pengelola';        -- Peran (pengelola/pengganti/karyawan)
  v_auth_id uuid;
BEGIN
  -- Cari user di auth.users
  SELECT id INTO v_auth_id
  FROM auth.users
  WHERE email = v_email;

  IF v_auth_id IS NULL THEN
    RAISE EXCEPTION 'User dengan email % tidak ditemukan. Buat user di Authentication dulu.', v_email;
  END IF;

  -- Cek apakah sudah ada di pengguna
  IF EXISTS (SELECT 1 FROM pengguna WHERE auth_id = v_auth_id) THEN
    UPDATE pengguna SET nama = v_nama, peran = v_peran, aktif = true, updated_at = now() WHERE auth_id = v_auth_id;
    RAISE NOTICE 'User % sudah ada, data diperbarui.', v_email;
  ELSE
    INSERT INTO pengguna (auth_id, nama, peran, aktif, created_at, updated_at)
    VALUES (v_auth_id, v_nama, v_peran, true, now(), now());
    RAISE NOTICE 'User % berhasil ditambahkan dengan peran %', v_email, v_peran;
  END IF;
END $$;

-- Tampilkan hasil
SELECT p.id, au.email, p.peran, p.aktif
FROM pengguna p
JOIN auth.users au ON p.auth_id = au.id
WHERE au.email = 'rafs@rafs.co';  -- Email user (sama dengan di atas)
