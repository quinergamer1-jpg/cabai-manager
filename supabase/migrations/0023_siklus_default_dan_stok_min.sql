-- 0023_siklus_default_dan_stok_min.sql
-- 1. Menambahkan penanda siklus default lintas perangkat.
-- 2. Menambahkan batas stok minimum pada master produk untuk peringatan stok menipis.

ALTER TABLE siklus
  ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;

ALTER TABLE produk
  ADD COLUMN IF NOT EXISTS stok_min numeric;
