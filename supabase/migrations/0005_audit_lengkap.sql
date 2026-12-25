-- Migration: Audit lengkap — created_by/updated_by/deleted_by + trigger audit generik
-- Tujuan: setiap perubahan data tercatat siapa yang melakukannya
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run)

-- =========================================================
-- 1. Fungsi: resolve auth.uid() -> pengguna.id
-- =========================================================
create or replace function current_pengguna_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from pengguna where auth_id = auth.uid() limit 1;
$$;

-- =========================================================
-- 2. Tambah created_by ke tabel yang belum punya
-- =========================================================
alter table siklus              add column if not exists created_by uuid references pengguna(id);
alter table investor             add column if not exists created_by uuid references pengguna(id);
alter table janji_setor          add column if not exists created_by uuid references pengguna(id);
alter table produk               add column if not exists created_by uuid references pengguna(id);
alter table petak                add column if not exists created_by uuid references pengguna(id);
alter table pekerja              add column if not exists created_by uuid references pengguna(id);
alter table penjualan_piutang    add column if not exists created_by uuid references pengguna(id);
alter table periode              add column if not exists created_by uuid references pengguna(id);
alter table periode_bagian       add column if not exists created_by uuid references pengguna(id);
alter table cadangan_mutasi      add column if not exists created_by uuid references pengguna(id);
alter table talangan             add column if not exists created_by uuid references pengguna(id);
alter table talangan_pelunasan   add column if not exists created_by uuid references pengguna(id);
alter table gagal_total_catatan  add column if not exists created_by uuid references pengguna(id);
alter table pengingat_log        add column if not exists created_by uuid references pengguna(id);
alter table pengguna             add column if not exists created_by uuid references pengguna(id);
alter table chat_telegram        add column if not exists created_by uuid references pengguna(id);

-- =========================================================
-- 3. Tambah updated_by + updated_at ke tabel yang bisa diubah
-- =========================================================
alter table siklus              add column if not exists updated_by uuid references pengguna(id);
alter table investor             add column if not exists updated_by uuid references pengguna(id);
alter table produk               add column if not exists updated_by uuid references pengguna(id);
alter table petak                add column if not exists updated_by uuid references pengguna(id);
alter table pekerja              add column if not exists updated_by uuid references pengguna(id);
alter table absensi              add column if not exists updated_by uuid references pengguna(id);
alter table penjualan_piutang    add column if not exists updated_by uuid references pengguna(id);
alter table periode              add column if not exists updated_by uuid references pengguna(id);
alter table periode_bagian       add column if not exists updated_by uuid references pengguna(id);
alter table talangan             add column if not exists updated_by uuid references pengguna(id);
alter table talangan_pelunasan   add column if not exists updated_by uuid references pengguna(id);
alter table cadangan_mutasi      add column if not exists updated_by uuid references pengguna(id);
alter table penghentian          add column if not exists updated_by uuid references pengguna(id);
alter table gagal_total_catatan  add column if not exists updated_by uuid references pengguna(id);
alter table pengingat_log        add column if not exists updated_by uuid references pengguna(id);
alter table pengguna             add column if not exists updated_by uuid references pengguna(id);
alter table chat_telegram        add column if not exists updated_by uuid references pengguna(id);
alter table janji_setor          add column if not exists updated_by uuid references pengguna(id);

alter table petak                add column if not exists updated_at timestamptz;
alter table pekerja              add column if not exists updated_at timestamptz;
alter table absensi              add column if not exists updated_at timestamptz;
alter table penjualan_piutang    add column if not exists updated_at timestamptz;
alter table periode_bagian       add column if not exists updated_at timestamptz;
alter table talangan             add column if not exists updated_at timestamptz;
alter table talangan_pelunasan   add column if not exists updated_at timestamptz;
alter table penghentian          add column if not exists updated_at timestamptz;
alter table gagal_total_catatan  add column if not exists updated_at timestamptz;
alter table pengingat_log        add column if not exists updated_at timestamptz;
alter table janji_setor          add column if not exists updated_at timestamptz;
alter table cadangan_mutasi      add column if not exists updated_at timestamptz;
alter table periode              add column if not exists updated_at timestamptz;

-- =========================================================
-- 4. Tambah deleted_by ke tabel yang punya deleted_at
-- =========================================================
alter table produk               add column if not exists deleted_by uuid references pengguna(id);
alter table investor             add column if not exists deleted_by uuid references pengguna(id);
alter table pekerja              add column if not exists deleted_by uuid references pengguna(id);
alter table pengingat_log        add column if not exists deleted_by uuid references pengguna(id);

-- =========================================================
-- 5. Trigger generik: catat setiap INSERT/UPDATE/DELETE ke audit_log
--    oleh = pengguna yang login (resolve dari auth.uid())
-- =========================================================
create or replace function audit_perubahan() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rid uuid;
begin
  if (tg_op = 'INSERT') then
    rid := (to_jsonb(new)->>'id')::uuid;
    insert into audit_log (tabel, record_id, aksi, sesudah, oleh, waktu)
    values (tg_table_name, rid, 'create', to_jsonb(new), current_pengguna_id(), now());
    return new;
  elsif (tg_op = 'UPDATE') then
    rid := (to_jsonb(new)->>'id')::uuid;
    insert into audit_log (tabel, record_id, aksi, sebelum, sesudah, oleh, waktu)
    values (tg_table_name, rid, 'update', to_jsonb(old), to_jsonb(new), current_pengguna_id(), now());
    return new;
  elsif (tg_op = 'DELETE') then
    rid := (to_jsonb(old)->>'id')::uuid;
    insert into audit_log (tabel, record_id, aksi, sebelum, oleh, waktu)
    values (tg_table_name, rid, 'soft_delete', to_jsonb(old), current_pengguna_id(), now());
    return old;
  end if;
  return null;
end $$;

-- Hapus trigger audit lama di pengingat_log (digantikan trigger generik
-- yang resolve auth.uid() -> pengguna.id dengan benar)
drop trigger if exists pengingat_log_audit on pengingat_log;
drop function if exists log_pengingat_audit();

-- Pasang trigger ke semua tabel data (kecuali audit_log sendiri)
do $$
declare
  t text;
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

-- =========================================================
-- 6. Auto-isi updated_at + updated_by saat UPDATE
-- =========================================================
create or replace function sentuh_updated_at() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := current_pengguna_id();
  return new;
end $$;

do $$
declare
  t text;
begin
  for t in
    select c.table_name
    from information_schema.columns c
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

-- =========================================================
-- 7. Auto-isi created_by saat INSERT (bila app tidak mengirim)
-- =========================================================
create or replace function isi_created_by() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is null then
    new.created_by := current_pengguna_id();
  end if;
  return new;
end $$;

do $$
declare
  t text;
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

-- =========================================================
-- 8. Auto-isi deleted_by saat soft delete (deleted_at diisi)
-- =========================================================
create or replace function isi_deleted_by() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    new.deleted_by := current_pengguna_id();
  end if;
  return new;
end $$;

do $$
declare
  t text;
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
