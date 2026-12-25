-- Migration: Tabel pengingat_log untuk tracking aktivitas
-- Supabase SQL Editor
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run)

-- Tabel untuk log pengingat yang sudah dilakukan
create table pengingat_log (
  id uuid primary key default gen_random_uuid(),
  siklus_id uuid not null references siklus(id),
  tanggal date not null,
  jenis text not null check (jenis in ('kocor', 'semprot_darurat', 'semprot_nutrisi', 'pupuk_susulan')),
  petak_id uuid references petak(id),
  aktivitas_id uuid references aplikasi(id),
  catatan text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Index untuk performa
create index on pengingat_log (siklus_id, tanggal);
create index on pengingat_log (siklus_id, jenis);

-- RLS policy
alter table pengingat_log enable row level security;

create policy pengelola_all on pengingat_log for all using (is_pengelola()) with check (is_pengelola());

-- Trigger untuk audit log
create or replace function log_pengingat_audit() returns trigger as $$
begin
  insert into audit_log (tabel, record_id, aksi, sebelum, sesudah, oleh, waktu)
  values (
    'pengingat_log',
    coalesce(NEW.id, OLD.id),
    case when TG_OP = 'INSERT' then 'create' when TG_OP = 'UPDATE' then 'update' else 'soft_delete' end,
    case when TG_OP = 'UPDATE' then row_to_json(OLD) else null end,
    case when TG_OP = 'DELETE' then null else row_to_json(NEW) end,
    auth.uid(),
    now()
  );
  return coalesce(NEW, OLD);
end;
$$ language plpgsql;

create trigger pengingat_log_audit
  after insert or update or delete on pengingat_log
  for each row execute function log_pengingat_audit();
