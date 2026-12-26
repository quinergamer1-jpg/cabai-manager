-- 0022_petak_detail.sql
-- Menambahkan detail opsional pada tabel petak: jumlah tanaman & link/koordinat Google Maps.

ALTER TABLE petak
  ADD COLUMN IF NOT EXISTS jumlah_tanaman integer,
  ADD COLUMN IF NOT EXISTS lokasi_maps text;
