-- Harga historis stok yang sudah masuk. Tidak membuat pembelian atau mutasi kas.
create table if not exists public.catatan_harga_stok (
  pembelian_id uuid primary key references public.pembelian(id),
  harga_total_barang bigint not null check (harga_total_barang > 0),
  toko_nama text,
  tanggal_beli date,
  created_at timestamptz not null default now()
);

alter table public.catatan_harga_stok enable row level security;
drop policy if exists pengelola_all on public.catatan_harga_stok;
create policy pengelola_all on public.catatan_harga_stok
  for all using (public.is_pengelola()) with check (public.is_pengelola());
create or replace function public.periksa_catatan_harga_stok() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.pembelian b where b.id = new.pembelian_id
    and b.jumlah > 0 and b.supplier like 'Koreksi stok:%' and b.harga_satuan = 0) then
    raise exception 'Harga historis hanya untuk catatan koreksi stok masuk tanpa harga.';
  end if;
  return new;
end $$;
drop trigger if exists periksa_catatan_harga on public.catatan_harga_stok;
create trigger periksa_catatan_harga before insert on public.catatan_harga_stok
  for each row execute function public.periksa_catatan_harga_stok();
drop trigger if exists catatan_harga_tetap on public.catatan_harga_stok;
create trigger catatan_harga_tetap before update or delete on public.catatan_harga_stok
  for each row execute function public.tolak_ubah_ledger();
notify pgrst, 'reload schema';
