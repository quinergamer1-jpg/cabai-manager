-- Migration 0040: master Toko/Supplier untuk pembelian
-- Tujuan: pilih toko dari daftar (bukan ketik ulang), riwayat harga per toko,
-- dan pembelian.toko_id untuk analisis harga antar toko.
-- Kolom pembelian.supplier (teks) dipertahankan untuk kompatibilitas.

create table if not exists toko (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null,
  keterangan  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz,
  created_by  uuid references pengguna(id),
  deleted_at  timestamptz,
  deleted_by  uuid references pengguna(id)
);

-- Satu nama toko hanya boleh satu baris (case-insensitive)
create unique index if not exists toko_nama_lower_idx on toko (lower(btrim(nama)));

alter table pembelian add column if not exists toko_id uuid references toko(id);
create index if not exists pembelian_toko_idx on pembelian (toko_id);

alter table toko enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'toko'
      and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on toko
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
end $$;

-- Backfill: supplier teks lama -> baris toko, lalu tautkan pembelian
insert into toko (nama)
select distinct btrim(supplier)
from pembelian
where supplier is not null and btrim(supplier) <> ''
on conflict do nothing;

update pembelian p
set toko_id = t.id
from toko t
where p.toko_id is null
  and p.supplier is not null
  and lower(btrim(p.supplier)) = lower(btrim(t.nama));

-- Pasang trigger audit & auto-kolom (blok generik, idempotent — sama seperti 0007)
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
