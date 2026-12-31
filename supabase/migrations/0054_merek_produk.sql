-- Merek bersifat opsional. Produk lama tetap tanpa merek sampai diisi.
alter table public.produk add column if not exists merek text;
notify pgrst, 'reload schema';
