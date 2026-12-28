-- Migration: 0031_aktivitas_lahan_lengkap.sql
-- Tujuan: input aktivitas pertanian lengkap (irigasi, pemangkasan, penyiangan,
-- penanaman), pengamatan cuaca, varietas/target/fase siklus, kategori
-- pengeluaran operasional diperluas.
--
-- CARA PAKAI: SQL Editor, setelah 0030.

-- =========================================================
-- 1. aplikasi: jenis baru + produk_id nullable utk non-produk
-- =========================================================
alter table aplikasi
  alter column produk_id drop not null;

alter table aplikasi
  drop constraint if exists aplikasi_jenis_check;
alter table aplikasi
  add constraint aplikasi_jenis_check
  check (jenis in (
    'pupuk_dasar','pupuk_susulan','kocor','semprot',
    'penyiraman','pemangkasan','penyiangan','penanaman'
  ));

-- =========================================================
-- 2. pengamatan: jenis cuaca + curah hujan
-- =========================================================
alter table pengamatan
  alter column jenis drop not null;

alter table pengamatan
  drop constraint if exists pengamatan_jenis_check;
alter table pengamatan
  add constraint pengamatan_jenis_check
  check (jenis in ('pertumbuhan','hama','penyakit','cuaca'));

alter table pengamatan
  add column if not exists curah_hujan_mm numeric(6,1)
    check (curah_hujan_mm is null or curah_hujan_mm >= 0);
alter table pengamatan
  add column if not exists keterangan_cuaca text;

-- =========================================================
-- 3. siklus: varietas, target hasil, fase tanaman
-- =========================================================
alter table siklus add column if not exists varietas text;
alter table siklus add column if not exists target_kg numeric(12,3)
  check (target_kg is null or target_kg > 0);
alter table siklus add column if not exists target_omzet bigint
  check (target_omzet is null or target_omzet > 0);
alter table siklus add column if not exists fase text
  check (fase is null or fase in ('persiapan','vegetatif','generatif','reproduksi','pascapanen'));

-- =========================================================
-- 4. pengeluaran: kategori operasional diperluas
-- =========================================================
alter table pengeluaran
  drop constraint if exists pengeluaran_kategori_check;
alter table pengeluaran
  add constraint pengeluaran_kategori_check
  check (kategori in (
    'bibit','pupuk_dasar','pupuk_susulan','pupuk_daun','obat',
    'tenaga_kerja','penanaman','penaburan','irigasi','pemangkasan',
    'penyiangan','perawatan','transport','lain'
  ));
