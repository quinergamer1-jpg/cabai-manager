-- Migration: Pembayaran aktual ke investor selama siklus berjalan
--
-- MASALAH yang diperbaiki:
--   `periode_bagian.pembayaran`/`bagian_laba` adalah HAK yang dihitung saat rekap,
--   BUKAN bukti uang sudah keluar. Trigger kuitansi 0022 keliru menembak saat
--   hak tercatat — seolah sudah dibayar padahal belum tentu.
--
-- SOLUSI:
--   1. Tabel `pembayaran_investor` = satu baris per pembayaran RIEL ke investor
--      (modal atau laba, dari kas/rekening atau cadangan).
--   2. Trigger kuitansi dipindah ke tabel ini — kuitansi hanya terbit saat uang
--      benar-benar dibayarkan.
--   3. Trigger periode_bagian DIHAPUS (pembayaran di sana = hak, bukan bayar).
--   4. Trigger penutupan_porsi DIPERTAHANKAN (modal_terbayar/laba_terbayar di
--      sana memang pembayaran riil lewat PenutupanBayarScreen).
--   5. Soft-delete pembayaran ikut menonaktifkan kuitansinya (referensi_id).
--
-- CARA PAKAI: SQL Editor, setelah 0022.

-- =========================================================
-- 1. Tabel pembayaran_investor
-- =========================================================
create table if not exists pembayaran_investor (
  id             uuid primary key default gen_random_uuid(),
  siklus_id      uuid references siklus(id),
  investor_id    uuid not null references investor(id),
  jenis          text not null check (jenis in ('modal','laba')),
  jumlah         bigint not null check (jumlah > 0),
  sumber         text not null check (sumber in ('kas','cadangan')),
  metode         text,                            -- tunai/transfer bila sumber kas
  akun_id        uuid references akun_dana(id),   -- akun yang dipakai (null bila cadangan)
  kas_keluar_id  uuid,                            -- tautan baris kas_keluar pendamping
  tanggal        date not null,
  keterangan     text,
  created_by     uuid references pengguna(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz,
  deleted_at     timestamptz,
  deleted_by     uuid references pengguna(id)
);

create index if not exists pembayaran_investor_investor_idx on pembayaran_investor (investor_id);
create index if not exists pembayaran_investor_siklus_idx   on pembayaran_investor (siklus_id);

alter table pembayaran_investor enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pembayaran_investor' and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on pembayaran_investor
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
end $$;

-- =========================================================
-- 2. Pindahkan trigger kuitansi: periode_bagian -> pembayaran_investor
-- =========================================================
drop trigger if exists kuitansi_periode_bagian_trg on periode_bagian;
drop function if exists trg_kuitansi_periode_bagian();

create or replace function trg_kuitansi_pembayaran_investor() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nama text;
begin
  select nama into v_nama from investor where id = new.investor_id;
  perform terbitkan_kuitansi(
    new.investor_id,
    new.jenis,
    new.jumlah,
    'periode',
    new.id,
    'Pembayaran ' ||
      case when new.jenis = 'modal' then 'pengembalian modal' else 'bagian laba' end ||
      ' berjalan — ' || coalesce(v_nama, 'investor') ||
      case when new.sumber = 'cadangan' then ' (dari cadangan)' else '' end
  );
  return new;
end $$;

drop trigger if exists kuitansi_pembayaran_investor_trg on pembayaran_investor;
create trigger kuitansi_pembayaran_investor_trg
after insert on pembayaran_investor
for each row execute function trg_kuitansi_pembayaran_investor();

-- Soft-delete pembayaran -> kuitansi terkait ikut nonaktif
create or replace function trg_hapus_kuitansi_pembayaran() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update kuitansi
      set deleted_at = now()
      where referensi_id = new.id
        and sumber = 'periode'
        and deleted_at is null;
  end if;
  return new;
end $$;

drop trigger if exists hapus_kuitansi_pembayaran_trg on pembayaran_investor;
create trigger hapus_kuitansi_pembayaran_trg
after update on pembayaran_investor
for each row execute function trg_hapus_kuitansi_pembayaran();

-- =========================================================
-- 3. Trigger audit & auto-kolom untuk tabel baru
-- =========================================================
drop trigger if exists audit_perubahan_trg on pembayaran_investor;
create trigger audit_perubahan_trg after insert or update or delete on pembayaran_investor
  for each row execute function audit_perubahan();

drop trigger if exists sentuh_updated_trg on pembayaran_investor;
create trigger sentuh_updated_trg before update on pembayaran_investor
  for each row execute function sentuh_updated_at();

drop trigger if exists isi_created_by_trg on pembayaran_investor;
create trigger isi_created_by_trg before insert on pembayaran_investor
  for each row execute function isi_created_by();

drop trigger if exists isi_deleted_by_trg on pembayaran_investor;
create trigger isi_deleted_by_trg before update on pembayaran_investor
  for each row execute function isi_deleted_by();
