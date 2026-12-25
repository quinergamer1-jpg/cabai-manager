-- 0018_siklus_stok_akhir.sql
-- Mencatat keputusan & nilai sisa stok/aset saat tutup siklus.
-- Kesepakatan baru (revisi MoU/proposal): estimasi nilai x 80% (penyusutan),
-- atau harga jual negosiasi ke Pengelola (bisa dipotong lagi).

alter table siklus
  add column if not exists stok_akhir_keputusan text
    check (stok_akhir_keputusan in ('bagi_hasil','jual_pengelola','pakai_berikut')),
  add column if not exists stok_akhir_estimasi bigint check (stok_akhir_estimasi is null or stok_akhir_estimasi >= 0),
  add column if not exists stok_akhir_nilai bigint check (stok_akhir_nilai is null or stok_akhir_nilai >= 0),
  add column if not exists stok_akhir_harga_jual bigint check (stok_akhir_harga_jual is null or stok_akhir_harga_jual >= 0);
