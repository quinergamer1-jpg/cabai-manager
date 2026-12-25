-- Migration: Perbaikan skema untuk tracking aktivitas yang lebih rapih
-- Tujuan: Memudahkan analisis data, laporan, dan evaluasi disiplin kerja
--
-- CARA PAKAI:
-- 1. Buka Supabase Dashboard → SQL Editor
-- 2. Copy-paste script ini
-- 3. Jalankan (Run)

-- =========================================================
-- 1. Tambah petak_id ke petikan (panen per petak)
-- =========================================================
alter table petikan
  add column if not exists petak_id uuid references petak(id);

-- Index untuk query cepat
create index if not exists idx_petikan_petak on petikan(petak_id);

-- =========================================================
-- 2. Tambah pekerja_id ke aplikasi (siapa yang menyemprot/kocor/pupuk)
-- =========================================================
alter table aplikasi
  add column if not exists pekerja_id uuid references pekerja(id);

-- Index untuk query cepat
create index if not exists idx_aplikasi_pekerja on aplikasi(pekerja_id);

-- =========================================================
-- 3. Tambah siklus_id + petak_id + link ke absensi
-- (absensi sebelumnya tidak punya siklus_id padahal kode mengirimnya)
-- =========================================================
alter table absensi
  add column if not exists siklus_id uuid references siklus(id),
  add column if not exists petak_id uuid references petak(id),
  add column if not exists aplikasi_id uuid references aplikasi(id),
  add column if not exists petikan_id uuid references petikan(id),
  add column if not exists kg_pekerja numeric(12,3);
  -- kg_pekerja: porsi kg panen per pekerja (untuk hitung rata-rata per orang)

-- Index untuk query cepat
create index if not exists idx_absensi_siklus on absensi(siklus_id);
create index if not exists idx_absensi_petak on absensi(petak_id);
create index if not exists idx_absensi_aplikasi on absensi(aplikasi_id);
create index if not exists idx_absensi_petikan on absensi(petikan_id);

-- Backfill siklus_id dari pekerja untuk data lama
update absensi a
set siklus_id = p.siklus_id
from pekerja p
where a.pekerja_id = p.id and a.siklus_id is null;

-- =========================================================
-- 4. Tambah jenis_kegiatan detail ke absensi (opsional, untuk analisis)
-- =========================================================
alter table absensi
  add column if not exists jenis_kegiatan text;
  -- Contoh: 'semprot', 'kocor', 'pupuk', 'petik', 'olah_lahan', 'sortir'

-- =========================================================
-- 5. View untuk analisis produktivitas pekerja
-- =========================================================
create or replace view v_productivitas_pekerja as
select
  p.id as pekerja_id,
  p.nama as pekerja_nama,
  s.nama as siklus_nama,
  count(distinct a.tanggal) as hari_kerja,
  sum(a.jumlah_hari) as total_hari,
  sum(a.upah) as total_upah,
  count(distinct a.petikan_id) as jumlah_petikan,
  sum(coalesce(a.kg_pekerja, 0)) as total_kg_dipekerjakan,
  case
    when count(distinct a.petikan_id) > 0
    then round(sum(coalesce(a.kg_pekerja, 0)) / count(distinct a.petikan_id), 2)
    else null
  end as rata_rata_kg_per_petikan
from pekerja p
join siklus s on s.id = p.siklus_id
left join absensi a on a.pekerja_id = p.id
left join petikan pt on pt.id = a.petikan_id
where p.deleted_at is null
group by p.id, p.nama, s.nama;

-- =========================================================
-- 6. View untuk analisis aktivitas per petak
-- =========================================================
create or replace view v_aktivitas_per_petak as
select
  pt.id as petak_id,
  pt.nama as petak_nama,
  s.nama as siklus_nama,
  count(distinct ap.id) as total_aplikasi,
  count(distinct case when ap.jenis = 'semprot' then ap.id end) as total_semprot,
  count(distinct case when ap.jenis = 'kocor' then ap.id end) as total_kocor,
  count(distinct case when ap.jenis like 'pupuk%' then ap.id end) as total_pupuk,
  count(distinct pe.id) as total_pengamatan,
  count(distinct pi.id) as total_petikan,
  sum(pi.kg) as total_kg_panen
from petak pt
join siklus s on s.id = pt.siklus_id
left join aplikasi ap on ap.petak_id = pt.id
left join pengamatan pe on pe.petak_id = pt.id
left join petikan pi on pi.petak_id = pt.id
group by pt.id, pt.nama, s.nama;

-- =========================================================
-- 7. View untuk analisis biaya per kategori
-- =========================================================
create or replace view v_biaya_per_kategori as
select
  s.nama as siklus_nama,
  e.kategori,
  count(*) as jumlah_transaksi,
  sum(e.total) as total_biaya,
  avg(e.total) as rata_rata_biaya
from pengeluaran e
join siklus s on s.id = e.siklus_id
where e.deleted_at is null
group by s.nama, e.kategori;
