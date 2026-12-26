-- Migration: Laporan per kejadian investor + Kuitansi digital pembayaran investor
--
-- Bagian 1 — Laporan per kejadian (fitur 10):
--   Kolom `dilaporkan_at` pada petikan, talangan, cadangan_mutasi, penutupan,
--   dan gagal_total_catatan. Edge Function `laporan-kejadian` (dipanggil cron
--   tiap 10 menit) mengirim kabar ke grup investor lalu menandai baris.
--
-- Bagian 2 — Kuitansi digital:
--   Tabel `kuitansi` diterbitkan OTOMATIS oleh trigger setiap ada pembayaran
--   ke investor:
--     - periode_bagian.pembayaran  -> kuitansi jenis 'modal' (sumber 'periode')
--     - periode_bagian.bagian_laba -> kuitansi jenis 'laba'  (sumber 'periode')
--     - penutupan_porsi.modal_terbayar / laba_terbayar (naik) -> kuitansi
--       jenis 'modal'/'laba' (sumber 'penutupan')
--   Investor menandatangani lewat halaman investor (token read-only) —
--   tanpa login, tanpa menyimpan data rekening.
--
-- CARA PAKAI: SQL Editor, setelah 0021.

-- =========================================================
-- 1. Penanda laporan per kejadian
-- =========================================================
alter table petikan             add column if not exists dilaporkan_at timestamptz;
alter table talangan             add column if not exists dilaporkan_at timestamptz;
alter table cadangan_mutasi      add column if not exists dilaporkan_at timestamptz;
alter table penutupan            add column if not exists dilaporkan_at timestamptz;
alter table gagal_total_catatan  add column if not exists dilaporkan_at timestamptz;

-- =========================================================
-- 2. Tabel kuitansi
-- =========================================================
create table if not exists kuitansi (
  id           uuid primary key default gen_random_uuid(),
  investor_id  uuid not null references investor(id),
  siklus_id    uuid references siklus(id),
  jenis        text not null check (jenis in ('modal','laba')),
  jumlah       bigint not null check (jumlah > 0),
  sumber       text not null check (sumber in ('periode','penutupan')),
  referensi_id uuid,                 -- id baris asal (periode_bagian / penutupan_porsi)
  keterangan   text,
  ttd_oleh     text,                  -- nama yang menandatangani (diisi investor)
  ttd_at       timestamptz,
  created_by   uuid references pengguna(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid references pengguna(id)
);

create index if not exists kuitansi_investor_idx on kuitansi (investor_id);
create index if not exists kuitansi_siklus_idx   on kuitansi (siklus_id);

alter table kuitansi enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'kuitansi' and policyname = 'pengelola_all'
  ) then
    create policy pengelola_all on kuitansi
      for all using (is_pengelola()) with check (is_pengelola());
  end if;
end $$;

-- =========================================================
-- 3. Penerbitan kuitansi otomatis
-- =========================================================
create or replace function terbitkan_kuitansi(
  p_investor_id uuid,
  p_jenis text,
  p_jumlah bigint,
  p_sumber text,
  p_referensi_id uuid,
  p_keterangan text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_siklus uuid;
begin
  if p_jumlah is null or p_jumlah <= 0 then
    return;
  end if;
  select siklus_id into v_siklus from investor where id = p_investor_id;
  insert into kuitansi (investor_id, siklus_id, jenis, jumlah, sumber, referensi_id, keterangan)
  values (p_investor_id, v_siklus, p_jenis, p_jumlah, p_sumber, p_referensi_id, p_keterangan);
end $$;

-- periode_bagian: INSERT (nilai awal) atau UPDATE (selisih kenaikan)
create or replace function trg_kuitansi_periode_bagian() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_modal bigint;
  v_laba  bigint;
  v_per   integer;
begin
  if new.investor_id is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    v_modal := coalesce(new.pembayaran, 0);
    v_laba  := coalesce(new.bagian_laba, 0);
  else
    v_modal := coalesce(new.pembayaran, 0) - coalesce(old.pembayaran, 0);
    v_laba  := coalesce(new.bagian_laba, 0) - coalesce(old.bagian_laba, 0);
  end if;
  select nomor into v_per from periode where id = new.periode_id;
  perform terbitkan_kuitansi(
    new.investor_id, 'modal', v_modal, 'periode', new.id,
    'Pengembalian modal periode #' || coalesce(v_per::text, '?')
  );
  perform terbitkan_kuitansi(
    new.investor_id, 'laba', v_laba, 'periode', new.id,
    'Pembagian laba periode #' || coalesce(v_per::text, '?')
  );
  return new;
end $$;

drop trigger if exists kuitansi_periode_bagian_trg on periode_bagian;
create trigger kuitansi_periode_bagian_trg
after insert or update on periode_bagian
for each row execute function trg_kuitansi_periode_bagian();

-- penutupan_porsi: hanya kolom *_terbayar (pembayaran riil), bukan hak_*
create or replace function trg_kuitansi_penutupan_porsi() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_modal bigint;
  v_laba  bigint;
begin
  if tg_op = 'INSERT' then
    v_modal := coalesce(new.modal_terbayar, 0);
    v_laba  := coalesce(new.laba_terbayar, 0);
  else
    v_modal := coalesce(new.modal_terbayar, 0) - coalesce(old.modal_terbayar, 0);
    v_laba  := coalesce(new.laba_terbayar, 0) - coalesce(old.laba_terbayar, 0);
  end if;
  perform terbitkan_kuitansi(
    new.investor_id, 'modal', v_modal, 'penutupan', new.id,
    'Pembayaran penutupan — pengembalian modal (' || coalesce(new.investor_nama, 'investor') || ')'
  );
  perform terbitkan_kuitansi(
    new.investor_id, 'laba', v_laba, 'penutupan', new.id,
    'Pembayaran penutupan — bagian laba (' || coalesce(new.investor_nama, 'investor') || ')'
  );
  return new;
end $$;

drop trigger if exists kuitansi_penutupan_porsi_trg on penutupan_porsi;
create trigger kuitansi_penutupan_porsi_trg
after insert or update on penutupan_porsi
for each row execute function trg_kuitansi_penutupan_porsi();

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

-- =========================================================
-- 5. Cron: laporan per kejadian (tiap 10 menit)
--    + peringatan dini harian (08:00 WIB / 01:00 UTC)
-- PRASYARAT: pg_cron & pg_net aktif (sudah dari migrasi 0013).
-- =========================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('laporan-kejadian-investor')
where exists (select 1 from cron.job where jobname = 'laporan-kejadian-investor');

select cron.schedule(
  'laporan-kejadian-investor',
  '*/10 * * * *',
  $cmd$
  select net.http_post(
    url := 'https://fzvmnirvhbudoscvairo.supabase.co/functions/v1/laporan-kejadian',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_rRJuvSONe-Yfhj5g10eKDg_6kcMsUAJ'
    ),
    body := '{}'::jsonb
  ) as request_id;
  $cmd$
);

select cron.unschedule('peringatan-investor-harian')
where exists (select 1 from cron.job where jobname = 'peringatan-investor-harian');

select cron.schedule(
  'peringatan-investor-harian',
  '0 1 * * *',
  $cmd$
  select net.http_post(
    url := 'https://fzvmnirvhbudoscvairo.supabase.co/functions/v1/laporan-kejadian',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_rRJuvSONe-Yfhj5g10eKDg_6kcMsUAJ'
    ),
    body := '{"mode":"cek_harian"}'::jsonb
  ) as request_id;
  $cmd$
);
