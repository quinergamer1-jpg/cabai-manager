-- Gunakan subtotal kemasan dari aplikasi agar pembulatan harga per ml/gram
-- tidak mengubah total nota. Baris lama tetap memakai perhitungan sebelumnya.
-- Tanpa CASCADE: dependensi tambahan akan membatalkan migrasi ini.
begin;
alter table public.pembelian add column if not exists subtotal_barang bigint;
alter table public.pembelian drop column total;
alter table public.pembelian add column total bigint generated always as (
  coalesce(subtotal_barang, round(jumlah * harga_satuan)::bigint) + ongkir
) stored;
notify pgrst, 'reload schema';
commit;
