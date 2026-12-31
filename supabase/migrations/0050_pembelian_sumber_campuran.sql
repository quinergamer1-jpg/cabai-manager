-- Nota yang dibayar dari beberapa akun memakai rincian pembelian_bayar.
alter table public.pembelian drop constraint if exists pembelian_sumber_dana_check;
alter table public.pembelian add constraint pembelian_sumber_dana_check
  check (sumber_dana in ('kas','aset','cadangan','hutang','pengelola','pribadi','campuran'));

notify pgrst, 'reload schema';
