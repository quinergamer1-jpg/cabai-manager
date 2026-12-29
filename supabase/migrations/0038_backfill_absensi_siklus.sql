-- Migration: backfill absensi.siklus_id yang kosong
-- FormAktivitasModal lama tidak mengirim siklus_id pada baris absensi,
-- sehingga upah aktivitas produk tidak terfilter per siklus.
-- Sumber penentuan (urutan prioritas): petikan -> petak -> pekerja.
update absensi a
set siklus_id = coalesce(
  (select p.siklus_id from petikan p where p.id = a.petikan_id),
  (select pt.siklus_id from petak pt where pt.id = a.petak_id),
  (select pk.siklus_id from pekerja pk where pk.id = a.pekerja_id)
)
where a.siklus_id is null;
