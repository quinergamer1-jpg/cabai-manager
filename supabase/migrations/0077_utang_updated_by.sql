-- Perbaiki pelunasan utang: trigger sentuh_updated_at mengisi updated_by.
-- Skema lama belum memiliki kolom tersebut sehingga pelunasan yang mengubah
-- status menjadi lunas gagal di tengah transaksi.
alter table public.utang
  add column if not exists updated_by uuid references public.pengguna(id);
