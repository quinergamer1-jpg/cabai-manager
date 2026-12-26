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

-- Trigger ledger (0001) menolak SEMUA update/delete pada petikan & pengeluaran.
-- periode_id adalah penanda administrasi rekap — BUKAN data keuangan — sehingga
-- aman untuk diubah. Ganti trigger kedua tabel agar update yang HANYA mengubah
-- periode_id tetap ditolak kecuali... (lihat fungsi di bawah: hanya periode_id
-- yang boleh berubah; kolom lain tetap terkunci).
create or replace function tolak_ubah_ledger_kecuali_periode() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE'
     and (to_jsonb(new) - 'periode_id') = (to_jsonb(old) - 'periode_id') then
    return new;
  end if;
  raise exception 'Data ledger tidak boleh diubah atau dihapus. Gunakan entri koreksi.';
end $$;

drop trigger if exists ledger_petikan on petikan;
create trigger ledger_petikan before update or delete on petikan
  for each row execute function tolak_ubah_ledger_kecuali_periode();

drop trigger if exists ledger_pengeluaran on pengeluaran;
create trigger ledger_pengeluaran before update or delete on pengeluaran
  for each row execute function tolak_ubah_ledger_kecuali_periode();

-- Backfill ke periode terakhir tiap siklus (bila ada).
-- CATATAN: petikan & pengeluaran adalah tabel ledger (insert-only, koreksi
-- lewat entri pembalik) — tidak punya deleted_at, jadi tidak difilter.
update petikan p
   set periode_id = lp.id
  from (
    select distinct on (siklus_id) id, siklus_id
      from periode
     order by siklus_id, nomor desc
  ) lp
 where p.siklus_id = lp.siklus_id
   and p.periode_id is null;

update pengeluaran e
   set periode_id = lp.id
  from (
    select distinct on (siklus_id) id, siklus_id
      from periode
     order by siklus_id, nomor desc
  ) lp
 where e.siklus_id = lp.siklus_id
   and e.periode_id is null;
