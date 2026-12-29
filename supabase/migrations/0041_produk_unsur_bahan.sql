-- Migration 0041: info kimia produk
-- unsur_hara: untuk pupuk/kocor (mis. "16-16-16", "1% Zn")
-- bahan_aktif: untuk semprot/obat (mis. "Abamectin 3%")
-- Teks bebas — belum dipakai untuk validasi IRAC (fase dua).

alter table produk add column if not exists unsur_hara text;
alter table produk add column if not exists bahan_aktif text;
