-- Migration: Slip Pembayaran Upah (nota TTD pekerja)
-- Tujuan: bukti pembayaran upah per pekerja — rincian kerja, total, TTD digital.
-- Link publik memakai token_akses (uuid acak) lewat RPC security definer,
-- sehingga pekerja bisa buka & tanda tangan TANPA login.
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run) — SETELAH 0004, 0005, 0006

-- =========================================================
-- 1. Kolom baru di absensi: tautan ke slip & waktu bayar
-- =========================================================
alter table absensi add column if not exists slip_pembayaran_id uuid;
alter table absensi add column if not exists dibayar_at timestamptz;

-- =========================================================
-- 2. Tabel slip_pembayaran
-- =========================================================
create table if not exists slip_pembayaran (
  id uuid primary key default gen_random_uuid(),
  token_akses uuid not null default gen_random_uuid() unique,
  pekerja_id uuid not null references pekerja(id),
  nama_pekerja text not null,
  siklus_id uuid references siklus(id),
  total_upah bigint not null,
  jumlah_catatan integer not null,
  rincian jsonb not null default '[]'::jsonb,
  metode_bayar text not null default 'tunai',
  sumber_dana text,
  status_ttd text not null default 'menunggu',
  ttd_pekerja text,
  ttd_pada timestamptz,
  created_by uuid references pengguna(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid references pengguna(id),
  constraint slip_status_ttd_check check (status_ttd in ('menunggu', 'ditandatangani')),
  constraint slip_metode_check check (metode_bayar in ('tunai', 'transfer'))
);

create index if not exists slip_pembayaran_pekerja_idx on slip_pembayaran (pekerja_id);
create index if not exists slip_pembayaran_siklus_idx on slip_pembayaran (siklus_id);
create index if not exists absensi_slip_idx on absensi (slip_pembayaran_id);

-- FK ditambah terpisah agar idempotent
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'absensi_slip_pembayaran_fk'
  ) then
    alter table absensi
      add constraint absensi_slip_pembayaran_fk
      foreign key (slip_pembayaran_id) references slip_pembayaran(id);
  end if;
end $$;

alter table slip_pembayaran enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'slip_pembayaran'
      and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on slip_pembayaran
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
end $$;

-- =========================================================
-- 3. RPC publik (anon) — akses slip lewat token tanpa login
-- =========================================================
create or replace function publik_slip_by_token(p_token uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  select * into r from slip_pembayaran
   where token_akses = p_token and deleted_at is null;
  if not found then
    return null;
  end if;
  return json_build_object(
    'id', r.id,
    'nama_pekerja', r.nama_pekerja,
    'total_upah', r.total_upah,
    'jumlah_catatan', r.jumlah_catatan,
    'rincian', r.rincian,
    'metode_bayar', r.metode_bayar,
    'created_at', r.created_at,
    'status_ttd', r.status_ttd,
    'ttd_pekerja', r.ttd_pekerja,
    'ttd_pada', r.ttd_pada
  );
end $$;

create or replace function publik_ttd_slip(p_token uuid, p_nama text, p_ttd text)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_nama text;
begin
  select id, nama_pekerja into v_id, v_nama
    from slip_pembayaran
   where token_akses = p_token
     and deleted_at is null
     and status_ttd = 'menunggu';
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Slip tidak ditemukan atau sudah ditandatangani.');
  end if;

  update slip_pembayaran
     set status_ttd = 'ditandatangani',
         ttd_pekerja = coalesce(nullif(btrim(coalesce(p_nama, '')), ''), nullif(btrim(coalesce(p_ttd, '')), ''), v_nama),
         ttd_pada = now()
   where id = v_id;

  -- Coret juga absensi terkait agar nama TTD tampil di daftar upah
  update absensi
     set ttd_pekerja = coalesce(nullif(btrim(coalesce(p_nama, '')), ''), nullif(btrim(coalesce(p_ttd, '')), ''), v_nama)
   where slip_pembayaran_id = v_id
     and status_bayar = 'lunas';

  return json_build_object('ok', true, 'pesan', 'Tanda tangan tercatat.');
end $$;

grant execute on function publik_slip_by_token(uuid) to anon, authenticated;
grant execute on function publik_ttd_slip(uuid, text, text) to anon, authenticated;

-- =========================================================
-- 4. Pasang ulang trigger audit & auto-kolom (tabel baru)
--    (blok sama dengan 0005 — idempotent, aman dijalankan ulang)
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
