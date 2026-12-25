-- Migration: Pembayaran nota pembelian multi-sumber (split payment)
-- Tujuan: satu nota pembelian bisa dibayar dari beberapa sumber sekaligus
-- (mis. 60% transfer BCA + 40% cadangan). Setiap bagian pembayaran
-- tercatat di pembelian_bayar; baris pembelian ditandai kelompok_id
-- dan sumber_dana 'campuran'.
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run) — setelah 0016

-- =========================================================
-- 1. Izinkan sumber_dana 'campuran' pada pembelian
--    (nota split-payment tidak lagi single-source)
-- =========================================================
alter table pembelian drop constraint if exists pembelian_sumber_dana_check;
alter table pembelian
  add constraint pembelian_sumber_dana_check
  check (sumber_dana in ('kas','aset','cadangan','campuran'));

-- =========================================================
-- 2. Kelompok nota pada pembelian
-- =========================================================
alter table pembelian add column if not exists kelompok_id uuid;
create index if not exists pembelian_kelompok_idx on pembelian (kelompok_id);

-- =========================================================
-- 2. Tabel rincian pembayaran per nota
-- =========================================================
create table if not exists pembelian_bayar (
  id           uuid primary key default gen_random_uuid(),
  kelompok_id  uuid not null,
  siklus_id    uuid references siklus(id),
  tanggal      date not null,
  sumber_dana  text not null check (sumber_dana in ('kas','cadangan')),
  metode       text check (metode in ('tunai','transfer')),
  akun_id      uuid references akun_dana(id),
  jumlah       bigint not null check (jumlah > 0),
  keterangan   text,
  created_by   uuid references pengguna(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid references pengguna(id)
);

create index if not exists pembelian_bayar_kelompok_idx on pembelian_bayar (kelompok_id);
create index if not exists pembelian_bayar_akun_idx on pembelian_bayar (akun_id);

alter table pembelian_bayar enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pembelian_bayar'
      and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on pembelian_bayar
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
end $$;

-- =========================================================
-- 3. Pasang trigger audit & auto-kolom (pola sama dengan 0005/0007)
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
