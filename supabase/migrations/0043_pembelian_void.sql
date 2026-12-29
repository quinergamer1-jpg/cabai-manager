-- Migration: Void / batalkan nota pembelian (entri pembalik)
-- Tujuan: nota salah input bisa dibatalkan TANPA mengubah/menghapus data
-- asli (ledger append-only, trigger tolak_ubah_ledger melarang UPDATE/DELETE).
-- Caranya: insert baris pembelian "cermin" dengan jumlah & ongkir NEGATIF
-- sehingga total generated menjadi negatif dan otomatis membalik semua
-- perhitungan (stok, saldo akun kas, proyeksi FIFO, laporan).
--
-- Perubahan:
--  1. pembelian.jumlah  : > 0  ->  <> 0  (baris pembalik boleh negatif)
--  2. pembelian.ongkir  : >= 0 -> dihapus (ongkir pembalik harus negatif
--     agar total = -total asli secara persis)
--  3. pembelian.keterangan : kolom baru untuk menandai "Void Nota #N"
--  4. pembelian_bayar.jumlah : > 0 -> <> 0 (pembalik split-payment)
--
-- CARA PAKAI: SQL Editor, setelah 0042.

-- =========================================================
-- 1. Izinkan baris pembalik (jumlah/ongkir negatif)
-- =========================================================
alter table pembelian drop constraint if exists pembelian_jumlah_check;
alter table pembelian
  add constraint pembelian_jumlah_check check (jumlah <> 0);

alter table pembelian drop constraint if exists pembelian_ongkir_check;

-- =========================================================
-- 2. Kolom keterangan untuk menandai baris void & alasan
-- =========================================================
alter table pembelian add column if not exists keterangan text;

-- Baris pembalik menunjuk kelompok/nota asal yang dibatalkan,
-- supaya aplikasi bisa menandai nota sebagai "Dibatalkan" & mencegah void ganda.
alter table pembelian add column if not exists void_untuk_kelompok_id uuid;

alter table pembelian_bayar drop constraint if exists pembelian_bayar_jumlah_check;
alter table pembelian_bayar
  add constraint pembelian_bayar_jumlah_check check (jumlah <> 0);
