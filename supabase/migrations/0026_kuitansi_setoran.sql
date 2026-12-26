-- Migration: Kuitansi digital untuk SETORAN modal investor
--
-- MASALAH:
--   Setoran investor (uang masuk) belum punya kuitansi digital yang bisa
--   ditandatangani investor lewat tautan baca-saja. Kuitansi yang ada baru
--   untuk pembayaran KELUAR (modal/laba). Investor butuh bukti setoran juga
--   supaya setorannya tercatat dan diakui dua pihak.
--
-- SOLUSI:
--   1. Perlebar CHECK jenis & sumber tabel `kuitansi` untuk menerima 'setoran'.
--   2. Trigger pada `setoran` AFTER INSERT -> terbitkan_kuitansi jenis
--      'setoran' / sumber 'setoran'. Investor menandatangani lewat halaman
--      investor (endpoint ttd_kuitansi sudah berlaku untuk semua jenis).
--
-- CATATAN:
--   Tabel `setoran` tidak punya deleted_at (ledger murni), jadi tidak ada
--   trigger hapus-kuitansi untuk setoran.
--
-- CARA PAKAI: SQL Editor, setelah 0025.

-- =========================================================
-- 1. Perlebar constraint jenis & sumber
-- =========================================================
alter table kuitansi drop constraint if exists kuitansi_jenis_check;
alter table kuitansi
  add constraint kuitansi_jenis_check check (jenis in ('modal','laba','setoran'));

alter table kuitansi drop constraint if exists kuitansi_sumber_check;
alter table kuitansi
  add constraint kuitansi_sumber_check check (sumber in ('periode','penutupan','setoran'));

-- =========================================================
-- 2. Kuitansi otomatis saat setoran dicatat
-- =========================================================
create or replace function trg_kuitansi_setoran() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nama text;
begin
  select nama into v_nama from investor where id = new.investor_id;
  perform terbitkan_kuitansi(
    new.investor_id,
    'setoran',
    new.jumlah,
    'setoran',
    new.id,
    'Setoran tahap ' || new.tahap ||
      ' — ' || new.tanggal ||
      ' — ' || case new.cara_bayar when 'transfer' then 'transfer' else 'tunai' end ||
      coalesce(' — ' || v_nama, '')
  );
  return new;
end $$;

drop trigger if exists kuitansi_setoran_trg on setoran;
create trigger kuitansi_setoran_trg
after insert on setoran
for each row execute function trg_kuitansi_setoran();
