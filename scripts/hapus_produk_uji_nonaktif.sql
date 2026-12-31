-- Jalankan manual setelah memeriksa ID. Hanya dua master uji nonaktif ini.
-- Tidak menghapus transaksi. Referensi FK lain akan membatalkan penghapusan bila ada.
begin;
delete from public.produk p
where p.id in ('401548b7-8563-45ac-95ec-498ea5335158',
               'c69cbd19-e197-4460-ba35-ba327ab53425')
  and p.deleted_at is not null
  and not exists (select 1 from public.pembelian b where b.produk_id = p.id)
  and not exists (select 1 from public.aplikasi a where a.produk_id = p.id)
returning p.id, p.nama;
commit;
