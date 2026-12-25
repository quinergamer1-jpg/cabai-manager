-- Trigger otomatis menambahkan user ke tabel pengguna
-- Saat user baru dibuat di Supabase Authentication
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run)
--
-- HASIL:
-- Setiap user baru yang dibuat di Authentication akan otomatis:
-- - Ditambahkan ke tabel pengguna
-- - Peran: pengelola (default)
-- - Status: aktif
-- - Nama: diambil dari email (sebelum @)

-- =====================================================
-- 1. Buat fungsi untuk auto-tambah user ke pengguna
-- =====================================================
CREATE OR REPLACE FUNCTION auto_tambah_pengguna()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Cek apakah user sudah ada di tabel pengguna
  IF NOT EXISTS (
    SELECT 1 FROM pengguna
    WHERE auth_id = NEW.id
  ) THEN
    -- Ambil nama dari email (bagian sebelum @)
    -- Contoh: rafs@rafs.co → nama: rafs
    DECLARE
      v_nama text;
    BEGIN
      v_nama := split_part(NEW.email, '@', 1);
      -- Kapitalisasi huruf pertama
      v_nama := initcap(v_nama);

      -- Insert ke tabel pengguna
      INSERT INTO pengguna (auth_id, nama, peran, aktif, created_at, updated_at)
      VALUES (NEW.id, v_nama, 'pengelola', true, now(), now());
    END;
  END IF;

  RETURN NEW;
END;
$$;

-- =====================================================
-- 2. Buat trigger pada auth.users
-- =====================================================
-- Hapus trigger jika sudah ada (untuk menghindari error)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Buat trigger baru
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION auto_tambah_pengguna();

-- =====================================================
-- 3. Verifikasi trigger berhasil dibuat
-- =====================================================
SELECT
  trigger_name,
  event_manipulation,
  event_object_table,
  action_statement
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';

-- Pesan: Trigger berhasil dibuat! User baru akan otomatis ditambahkan ke tabel pengguna.
