-- 0046: cegah duplikasi nama produk dan toko setelah normalisasi.
-- Nama dibandingkan tanpa membedakan huruf besar/kecil dan spasi berlebih.
-- Soft-deleted rows tetap boleh memiliki nama yang sama.

create unique index if not exists produk_nama_normalized_uq
  on public.produk ((lower(regexp_replace(trim(nama), '\s+', ' ', 'g'))))
  where deleted_at is null;

create unique index if not exists toko_nama_normalized_uq
  on public.toko ((lower(regexp_replace(trim(nama), '\s+', ' ', 'g'))))
  where deleted_at is null;
