-- Perluasan master barang dan sumber dana non-investor.
alter table public.produk add column if not exists kategori text;
alter table public.produk add column if not exists kelompok_barang text not null default 'persediaan';
alter table public.produk drop constraint if exists produk_kelompok_barang_check;
alter table public.produk add constraint produk_kelompok_barang_check
  check (kelompok_barang in ('persediaan','aset','jasa','lainnya'));

alter table public.pembelian drop constraint if exists pembelian_sumber_dana_check;
alter table public.pembelian add constraint pembelian_sumber_dana_check
  check (sumber_dana in ('kas','aset','cadangan','hutang','pengelola','pribadi'));

create index if not exists produk_kategori_idx on public.produk (kategori, kelompok_barang);
create index if not exists pembelian_sumber_dana_idx on public.pembelian (sumber_dana);
