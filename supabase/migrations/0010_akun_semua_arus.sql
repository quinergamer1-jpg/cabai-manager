-- Migration: Lengkapi arus kas — akun_id di setoran/pembelian/talangan
-- + tabel kas_keluar untuk pengeluaran non-pengeluaran (mis. bayar talangan)
--
-- Saldo akun = saldo_awal
--   + kas_masuk + setoran + talangan (uang masuk)
--   - pengeluaran(sumber kas) + pembelian(sumber kas) + kas_keluar (uang keluar)
--
-- CARA PAKAI: SQL Editor, setelah 0009.

-- =========================================================
-- 1. Kolom akun_id + metode
-- =========================================================
alter table setoran     add column if not exists akun_id uuid references akun_dana(id);
alter table pembelian   add column if not exists akun_id uuid references akun_dana(id);
alter table pembelian   add column if not exists metode text not null default 'tunai';
alter table talangan    add column if not exists akun_id uuid references akun_dana(id);
alter table talangan    add column if not exists metode text not null default 'tunai';
alter table pengeluaran add column if not exists metode text not null default 'tunai';

create index if not exists setoran_akun_idx    on setoran (akun_id);
create index if not exists pembelian_akun_idx  on pembelian (akun_id);
create index if not exists talangan_akun_idx   on talangan (akun_id);

-- =========================================================
-- 2. kas_keluar — uang keluar yang bukan 'pengeluaran'
--    (mis. pelunasan talangan, pengembalian pinjaman)
-- =========================================================
create table if not exists kas_keluar (
  id           uuid primary key,
  siklus_id    uuid references siklus(id),
  tanggal      date not null,
  tujuan       text not null,
  referensi_id uuid,
  jumlah       bigint not null check (jumlah > 0),
  metode       text,
  akun_id      uuid references akun_dana(id),
  keterangan   text,
  created_by   uuid references pengguna(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid references pengguna(id)
);

create index if not exists kas_keluar_siklus_idx on kas_keluar (siklus_id);
create index if not exists kas_keluar_akun_idx   on kas_keluar (akun_id);

alter table kas_keluar enable row level security;

-- Trigger akun untuk pengeluaran/kas_masuk: hormati metode (tunai->kas, transfer->bank)
create or replace function isi_akun_default() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.akun_id is null then
    if tg_table_name = 'kas_masuk' then
      new.akun_id := akun_dana_default_untuk(
        case when new.metode = 'transfer' then 'bank' else 'kas' end
      );
      if new.akun_id is null then
        new.akun_id := akun_dana_default_untuk(null);
      end if;
    else
      if new.sumber_dana is null or new.sumber_dana = 'kas' then
        new.akun_id := akun_dana_default_untuk(
          case when coalesce(new.metode, 'tunai') = 'transfer' then 'bank' else 'kas' end
        );
        if new.akun_id is null then
          new.akun_id := akun_dana_default_untuk(null);
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;

-- =========================================================
-- 3. Trigger auto-assign akun untuk tabel baru
--    Metode: kas_masuk/pengeluaran->metode, setoran->cara_bayar,
--    pembelian/talangan/kas_keluar->metode
-- =========================================================
create or replace function isi_akun_default_umum() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_metode text;
begin
  if new.akun_id is not null then
    return new;
  end if;
  v_metode := coalesce(
    (to_jsonb(new)->>'metode'),
    (to_jsonb(new)->>'cara_bayar'),
    'tunai'
  );
  new.akun_id := akun_dana_default_untuk(case when v_metode = 'transfer' then 'bank' else 'kas' end);
  if new.akun_id is null then
    new.akun_id := akun_dana_default_untuk(null);
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  for t in select unnest(array['setoran', 'pembelian', 'talangan', 'kas_keluar'])
  loop
    execute format('drop trigger if exists isi_akun_default_trg on %I', t);
    execute format(
      'create trigger isi_akun_default_trg before insert on %I for each row execute function isi_akun_default_umum()',
      t
    );
  end loop;
end $$;

-- RLS policy kas_keluar
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'kas_keluar' and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on kas_keluar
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
