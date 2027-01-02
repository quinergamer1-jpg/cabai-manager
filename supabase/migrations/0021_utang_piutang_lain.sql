-- Migration: Utang/piutang multi-payment — hutang dari semua jenis aktivitas
-- Tujuan: menampung hutang yang belum dibayar langsung (sewa mesin, pembelian,
-- jasa operasional, dll.) dan melunasinya bertahap dari akun mana pun.
--
--  1. utang:          catatan hutang ke pihak ketiga (pihak, jenis, jumlah).
--  2. utang_pelunasan: cicilan pelunasan per bagian pembayaran (tunai/transfer,
--     akun_id -> otomatis memutar saldo akun_dana).
--
-- Kontrak pencatatan (PENTING untuk semua layar):
--  - Saat hutang DICATAT: hanya insert ke `utang`. DILARANG insert ke
--    `pengeluaran`/`kas_keluar` — uang belum keluar.
--  - Saat hutang DILUNASI (UtangPiutangScreen):
--      * jenis 'pembelian'      -> insert `kas_keluar` (tujuan 'utang'),
--        karena `pembelian.total` sudah dihitung sebagai biaya saat pembelian.
--      * jenis lain (sewa/jasa/dll) -> insert `pengeluaran` (kategori 'lain',
--        sumber_dana 'kas', akun_id & metode dari bagian pembayaran), karena
--        belum ada baris biaya. Bila siklus tidak diketahui, fallback ke
--        `kas_keluar` agar saldo tetap benar.
--  - `pembelian`/`pembelian_bayar` kini boleh bersumber_dana 'hutang' (bayar
--    nanti lewat tabel `utang`). Saldo akun TIDAK berubah untuk sumber non-kas.
--
-- CARA PAKAI: SQL Editor, setelah 0020.

-- =========================================================
-- 1. Tabel utang & utang_pelunasan
-- =========================================================
create table if not exists utang (
  id              uuid primary key default gen_random_uuid(),
  siklus_id       uuid references siklus(id),
  tanggal         date not null default current_date,
  pihak           text not null,                 -- nama penagih/penyewa/supplier
  jenis           text not null default 'lainnya'
                  check (jenis in ('sewa_mesin','pembelian','jasa','lainnya')),
  barang_jasa     text,
  jumlah          bigint not null check (jumlah > 0),
  keterangan      text,
  referensi_tabel text,                          -- mis. 'pembelian', 'pengeluaran'
  referensi_id    uuid,                          -- id baris asal bila dihasilkan otomatis
  status          text not null default 'belum_lunas'
                  check (status in ('belum_lunas','lunas')),
  tanggal_lunas   date,
  created_by      uuid references pengguna(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz,
  updated_by      uuid references pengguna(id),
  deleted_at      timestamptz,
  deleted_by      uuid references pengguna(id)
);

create index if not exists utang_siklus_idx on utang (siklus_id);
create index if not exists utang_status_idx on utang (status);

create table if not exists utang_pelunasan (
  id           uuid primary key default gen_random_uuid(),
  utang_id     uuid not null references utang(id),
  siklus_id    uuid references siklus(id),
  tanggal      date not null,
  jumlah       bigint not null check (jumlah > 0),
  metode       text check (metode in ('tunai','transfer')),
  akun_id      uuid references akun_dana(id),
  keterangan   text,
  created_by   uuid references pengguna(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid references pengguna(id)
);

create index if not exists utang_pelunasan_utang_idx on utang_pelunasan (utang_id);
create index if not exists utang_pelunasan_akun_idx  on utang_pelunasan (akun_id);

alter table utang enable row level security;
alter table utang_pelunasan enable row level security;

-- Auto-isi akun default untuk pelunasan (metode tunai->kas, transfer->bank)
drop trigger if exists isi_akun_default_trg on utang_pelunasan;
create trigger isi_akun_default_trg before insert on utang_pelunasan
  for each row execute function isi_akun_default_umum();

-- =========================================================
-- 2. Izinkan sumber_dana 'hutang' pada pembelian & cicilannya
-- =========================================================
alter table pembelian drop constraint if exists pembelian_sumber_dana_check;
alter table pembelian
  add constraint pembelian_sumber_dana_check
  check (sumber_dana in ('kas','aset','cadangan','campuran','hutang'));

alter table pembelian_bayar drop constraint if exists pembelian_bayar_sumber_dana_check;
alter table pembelian_bayar
  add constraint pembelian_bayar_sumber_dana_check
  check (sumber_dana in ('kas','cadangan','hutang'));

-- =========================================================
-- 3. RLS policy
-- =========================================================
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'utang' and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on utang
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'utang_pelunasan' and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on utang_pelunasan
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
end $$;

-- =========================================================
-- 4. Pasang ulang trigger audit & auto-kolom (idempotent)
-- =========================================================
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public'
      and tablename <> 'audit_log'
      and tablename <> 'schema_migrations'
  loop
    execute format('drop trigger if exists audit_perubahan_trg on %I', t);
    execute format(
      'create trigger audit_perubahan_trg after insert or update or delete on %I for each row execute function audit_perubahan()',
      t
    );
  end loop;
end $$;

do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public'
      and c.column_name = 'updated_at'
      and c.table_name <> 'audit_log'
  loop
    execute format('drop trigger if exists sentuh_updated_trg on %I', t);
    execute format(
      'create trigger sentuh_updated_trg before update on %I for each row execute function sentuh_updated_at()',
      t
    );
  end loop;
end $$;

do $$
declare t text;
begin
  for t in
    select table_name from information_schema.columns
    where table_schema = 'public'
      and column_name = 'created_by'
      and table_name <> 'audit_log'
  loop
    execute format('drop trigger if exists isi_created_by_trg on %I', t);
    execute format(
      'create trigger isi_created_by_trg before insert on %I for each row execute function isi_created_by()',
      t
    );
  end loop;
end $$;

do $$
declare t text;
begin
  for t in
    select c1.table_name
    from information_schema.columns c1
    join information_schema.columns c2
      on c2.table_schema = c1.table_schema
     and c2.table_name = c1.table_name
     and c2.column_name = 'deleted_by'
    where c1.table_schema = 'public'
      and c1.column_name = 'deleted_at'
      and c1.table_name <> 'audit_log'
  loop
    execute format('drop trigger if exists isi_deleted_by_trg on %I', t);
    execute format(
      'create trigger isi_deleted_by_trg before update on %I for each row execute function isi_deleted_by()',
      t
    );
  end loop;
end $$;
