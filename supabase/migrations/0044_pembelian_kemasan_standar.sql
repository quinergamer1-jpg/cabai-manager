-- Simpan rincian kemasan asli agar riwayat tidak kehilangan konteks.
alter table produk add column if not exists satuan_stok text;
update produk set satuan_stok = case
  when lower(satuan_default) in ('kg','g','gr','gram','kilogram') then 'gram'
  when lower(satuan_default) in ('l','liter','ml','mililiter') then 'ml'
  else 'pcs' end
where satuan_stok is null;
alter table produk alter column satuan_stok set default 'pcs';
alter table produk alter column satuan_stok set not null;
alter table produk add constraint produk_satuan_stok_check check (satuan_stok in ('gram','ml','pcs'));

alter table pembelian add column if not exists jumlah_kemasan numeric(12,3);
alter table pembelian add column if not exists isi_per_kemasan numeric(12,3);
alter table pembelian add column if not exists satuan_isi text;
alter table pembelian add column if not exists harga_per_kemasan bigint;
alter table pembelian add column if not exists harga_per_satuan_dasar bigint;
alter table pembelian add column if not exists total_isi numeric(14,3);

-- Data lama tidak ditebak ukuran kemasannya. Tandai sebagai satu unit lama.
update pembelian set jumlah_kemasan = jumlah where jumlah_kemasan is null;
update pembelian set isi_per_kemasan = 1 where isi_per_kemasan is null;
update pembelian set satuan_isi = case when lower(satuan) in ('kg','g','gr','gram') then 'gram' when lower(satuan) in ('l','liter','ml') then 'ml' else 'pcs' end where satuan_isi is null;
update pembelian set harga_per_kemasan = harga_satuan where harga_per_kemasan is null;
update pembelian set total_isi = jumlah where total_isi is null;
update pembelian set harga_per_satuan_dasar = case when total_isi > 0 then round(total / total_isi)::bigint else 0 end where harga_per_satuan_dasar is null;

alter table pembelian alter column jumlah_kemasan set not null;
alter table pembelian alter column isi_per_kemasan set not null;
alter table pembelian alter column satuan_isi set not null;
alter table pembelian alter column harga_per_kemasan set not null;
alter table pembelian alter column total_isi set not null;
create index if not exists pembelian_produk_toko_tanggal_idx on pembelian (produk_id, toko_id, tanggal desc);
