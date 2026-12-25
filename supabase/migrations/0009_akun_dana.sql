-- Migration: Akun Dana (master rekening TANPA nomor rekening)
-- Tujuan: tahu saldo kas/bank per wadah uang.
--  - akun_dana: nama + jenis + saldo awal (nomor rekening TIDAK disimpan — aturan proyek)
--  - kas_masuk.akun_id & pengeluaran.akun_id: tautan ke akun
--  - Trigger default: bila akun_id kosong, pakai akun 'kas' aktif pertama
--    sehingga semua pencatatan lama/baru otomatis tertaut tanpa ubah semua form.
--
-- CARA PAKAI: SQL Editor, setelah 0008.

-- =========================================================
-- 1. Master akun dana
-- =========================================================
create table if not exists akun_dana (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null,
  jenis       text not null default 'kas' check (jenis in ('kas', 'bank', 'ewallet')),
  saldo_awal  bigint not null default 0,
  aktif       boolean not null default true,
  created_by  uuid references pengguna(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz,
  deleted_at  timestamptz,
  deleted_by  uuid references pengguna(id)
);

alter table akun_dana enable row level security;

-- Akun default "Kas Tunai" bila belum ada sama sekali
insert into akun_dana (nama, jenis, saldo_awal)
select 'Kas Tunai', 'kas', 0
where not exists (select 1 from akun_dana where deleted_at is null);

-- =========================================================
-- 2. Kolom akun_id
-- =========================================================
alter table kas_masuk    add column if not exists akun_id uuid references akun_dana(id);
alter table pengeluaran  add column if not exists akun_id uuid references akun_dana(id);

create index if not exists kas_masuk_akun_idx    on kas_masuk (akun_id);
create index if not exists pengeluaran_akun_idx  on pengeluaran (akun_id);

-- =========================================================
-- 3. Trigger: auto-isi akun default (kas aktif pertama)
-- =========================================================
create or replace function akun_dana_default_untuk(p_jenis text default 'kas')
returns uuid
language sql stable security definer set search_path = public as $$
  select id from akun_dana
   where deleted_at is null and aktif
     and (p_jenis is null or jenis = p_jenis)
   order by created_at asc
   limit 1;
$$;

create or replace function isi_akun_default() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.akun_id is null then
    -- Untuk kas_masuk: pilih akun sesuai metode (tunai->kas, transfer->bank)
    if tg_table_name = 'kas_masuk' then
      new.akun_id := akun_dana_default_untuk(
        case when new.metode = 'transfer' then 'bank' else 'kas' end
      );
      -- fallback: akun kas apa pun bila jenis tidak ada
      if new.akun_id is null then
        new.akun_id := akun_dana_default_untuk(null);
      end if;
    else
      -- Hanya pengeluaran dari kas yang tertaut ke akun;
      -- sumber aset/cadangan bukan kas
      if new.sumber_dana is null or new.sumber_dana = 'kas' then
        new.akun_id := akun_dana_default_untuk('kas');
        if new.akun_id is null then
          new.akun_id := akun_dana_default_untuk(null);
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists isi_akun_default_trg on kas_masuk;
create trigger isi_akun_default_trg before insert on kas_masuk
  for each row execute function isi_akun_default();

drop trigger if exists isi_akun_default_trg on pengeluaran;
create trigger isi_akun_default_trg before insert on pengeluaran
  for each row execute function isi_akun_default();

-- RLS policy untuk akun_dana
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'akun_dana' and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on akun_dana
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
