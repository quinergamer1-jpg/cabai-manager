-- Migration: simpan omzet & biaya mentah per periode rekap
--
-- MASALAH: tabel `periode` hanya menyimpan `kas_tersedia` (omzet - biaya -
-- kewajiban), sehingga omzet dan biaya per periode tidak bisa direkonstruksi.
-- Akibatnya pengisian otomatis omzet/biaya di layar Rekap salah hitung
-- (autoOmzet membengkak sebesar akumulasi biaya periode lalu, autoBiaya
-- menjumlahkan SEMUA pengeluaran sepanjang siklus).
--
-- SOLUSI: dua kolom baru untuk mencatat input mentah rekap.
-- Data periode lama bernilai 0 — perhitungannya mulai benar sejak rekap
-- berikutnya.
--
-- CARA PAKAI: SQL Editor, setelah 0027.

alter table periode
  add column if not exists omzet bigint not null default 0,
  add column if not exists biaya bigint not null default 0;
