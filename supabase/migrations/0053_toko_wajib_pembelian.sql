-- Pembelian baru wajib memiliki toko. Riwayat lama tidak diubah.
-- Koreksi stok masuk dan entri pembalik bukan pembelian baru.
alter table public.pembelian add constraint pembelian_toko_wajib_check check (
  jumlah < 0 or toko_id is not null or
  (coalesce(supplier like 'Koreksi stok:%', false) and harga_satuan = 0)
) not valid;
notify pgrst, 'reload schema';
