-- Migration: penanda periode rekap pada data transaksi
--
-- MASALAH: rekap periode hanya menjumlahkan total omzet/biaya tanpa menautkan
-- ke data aslinya — tidak ada cara melihat transaksi mana yang SUDAH dan
-- BELUM masuk rekap.
--
-- SOLUSI:
--   1. Kolom `periode_id` pada `petikan` & `pengeluaran`.
--   2. Saat rekap disimpan, semua baris petikan/pengeluaran siklus itu yang
--      belum bertanda diberi periode_id rekap tsb.
--   3. Backfill: data lama ditandai ke periode TERAKHIR siklusnya supaya
--      tidak terhitung ulang di rekap berikutnya (auto-isi mulai dari 0 untuk
--      data lama; petikan/pengeluaran baru setelah ini yang dihitung).
--
-- CARA PAKAI: SQL Editor, setelah 0028.

alter table petikan     add column if not exists periode_id uuid references periode(id);
alter table pengeluaran add column if not exists periode_id uuid references periode(id);

create index if not exists petikan_periode_idx     on petikan (periode_id);
create index if not exists pengeluaran_periode_idx on pengeluaran (periode_id);

-- Backfill ke periode terakhir tiap siklus (bila ada).
update petikan p
   set periode_id = lp.id
  from (
    select distinct on (siklus_id) id, siklus_id
      from periode
     order by siklus_id, nomor desc
  ) lp
 where p.siklus_id = lp.siklus_id
   and p.periode_id is null
   and p.deleted_at is null;

update pengeluaran e
   set periode_id = lp.id
  from (
    select distinct on (siklus_id) id, siklus_id
      from periode
     order by siklus_id, nomor desc
  ) lp
 where e.siklus_id = lp.siklus_id
   and e.periode_id is null
   and e.deleted_at is null;
