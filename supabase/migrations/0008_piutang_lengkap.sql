-- Migration: Piutang lengkap — jatuh tempo, pelunasan sebagian, kas masuk
-- Tujuan:
--  1. penjualan_piutang: tambah siklus_id + jatuh_tempo (kolom sudah ada tapi tak pernah diisi)
--  2. penjualan_piutang_pelunasan: cicilan pembayaran piutang
--  3. kas_masuk: arus kas masuk riil (penjualan tunai & pelunasan piutang)
--     CATATAN: omzet petikan sudah dihitung sebagai omzet; kas_masuk hanya
--     mencatat UANG masuk, supaya laporan bisa bedakan omzet vs kas riil.
--
-- CARA PAKAI: SQL Editor, setelah 0007.

-- =========================================================
-- 1. Kolom baru di penjualan_piutang
-- =========================================================
alter table penjualan_piutang add column if not exists siklus_id uuid references siklus(id);
alter table penjualan_piutang add column if not exists metode_bayar text;

create index if not exists piutang_siklus_idx on penjualan_piutang (siklus_id);
create index if not exists piutang_jatuh_tempo_idx on penjualan_piutang (jatuh_tempo);

-- =========================================================
-- 2. Pelunasan piutang (sebagian/bertahap)
-- =========================================================
create table if not exists penjualan_piutang_pelunasan (
  id           uuid primary key,
  piutang_id   uuid not null references penjualan_piutang(id),
  tanggal      date not null,
  jumlah       bigint not null check (jumlah > 0),
  metode       text not null default 'tunai',
  keterangan   text,
  created_by   uuid references pengguna(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid references pengguna(id)
);

create index if not exists piutang_pelunasan_piutang_idx
  on penjualan_piutang_pelunasan (piutang_id);

alter table penjualan_piutang_pelunasan enable row level security;

-- =========================================================
-- 3. Kas masuk (uang benar-benar diterima)
--    sumber: 'penjualan_tunai' | 'piutang' | 'lainnya'
-- =========================================================
create table if not exists kas_masuk (
  id           uuid primary key,
  siklus_id    uuid references siklus(id),
  tanggal      date not null,
  sumber       text not null,
  referensi_id uuid,
  jumlah       bigint not null check (jumlah > 0),
  metode       text,
  keterangan   text,
  created_by   uuid references pengguna(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid references pengguna(id)
);

create index if not exists kas_masuk_siklus_idx on kas_masuk (siklus_id);
create index if not exists kas_masuk_tanggal_idx on kas_masuk (tanggal);

alter table kas_masuk enable row level security;

-- =========================================================
-- 4. RLS: hanya pengelola
-- =========================================================
do $$
declare t text;
begin
  for t in select unnest(array['penjualan_piutang_pelunasan', 'kas_masuk'])
  loop
    execute format('alter table %I enable row level security', t);
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = t and policyname = 'pengelola_all'
    ) then
      execute format(
        'create policy pengelola_all on %I for all using (is_pengelola()) with check (is_pengelola())',
        t
      );
    end if;
  end loop;
end $$;

-- =========================================================
-- 5. Pasang ulang trigger audit & auto-kolom (idempotent)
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
