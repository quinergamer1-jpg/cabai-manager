-- Simpan nota dan seluruh dampak keuangannya dalam satu transaksi.
-- Perhitungan nominal tetap dilakukan oleh packages/core.
create or replace function public.simpan_nota_pembelian(
  p_pembelian jsonb,
  p_pembayaran jsonb,
  p_pengeluaran jsonb,
  p_cadangan jsonb,
  p_utang jsonb
) returns void
language plpgsql
as $$
begin
  insert into public.pembelian (
    id, siklus_id, tanggal, supplier, toko_id, produk_id, jumlah, satuan,
    harga_satuan, subtotal_barang, jumlah_kemasan, jenis_kemasan,
    isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar,
    total_isi, ongkir, kelompok_id, nomor_nota, sumber_dana, metode,
    akun_id, bukti_ref, created_by
  )
  select id, siklus_id, tanggal, supplier, toko_id, produk_id, jumlah, satuan,
    harga_satuan, subtotal_barang, jumlah_kemasan, jenis_kemasan,
    isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar,
    total_isi, ongkir, kelompok_id, nomor_nota, sumber_dana, metode,
    akun_id, bukti_ref, created_by
  from jsonb_populate_recordset(null::public.pembelian, p_pembelian);

  insert into public.pembelian_bayar (
    kelompok_id, siklus_id, tanggal, sumber_dana, metode, akun_id, jumlah, created_by
  )
  select kelompok_id, siklus_id, tanggal, sumber_dana, metode, akun_id, jumlah, created_by
  from jsonb_populate_recordset(null::public.pembelian_bayar, p_pembayaran);

  insert into public.pengeluaran (
    id, siklus_id, tanggal, kategori, barang_jasa, kegiatan, total,
    sumber_dana, akun_id, metode, status_anggaran, created_by
  )
  select id, siklus_id, tanggal, kategori, barang_jasa, kegiatan, total,
    sumber_dana, akun_id, metode, status_anggaran, created_by
  from jsonb_populate_recordset(null::public.pengeluaran, p_pengeluaran);

  insert into public.cadangan_mutasi (
    id, siklus_id, tanggal, jenis, jumlah, saldo_sesudah, keterangan, created_by, created_at
  )
  select id, siklus_id, tanggal, jenis, jumlah, saldo_sesudah, keterangan, created_by,
    clock_timestamp() + row_number() over () * interval '1 microsecond'
  from jsonb_populate_recordset(null::public.cadangan_mutasi, p_cadangan);

  insert into public.utang (
    id, siklus_id, tanggal, pihak, jenis, barang_jasa, jumlah,
    referensi_tabel, referensi_id, created_by
  )
  select id, siklus_id, tanggal, pihak, jenis, barang_jasa, jumlah,
    referensi_tabel, referensi_id, created_by
  from jsonb_populate_recordset(null::public.utang, p_utang);
end;
$$;

notify pgrst, 'reload schema';
