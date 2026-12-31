-- Satuan kemasan pembelian, terpisah dari satuan isi stok.
alter table public.pembelian
  add column if not exists jenis_kemasan text;

notify pgrst, 'reload schema';
