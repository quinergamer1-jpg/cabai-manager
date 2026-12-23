-- 0001_init.sql
-- Skema Aplikasi Budidaya Cabai Sangkuriang (PRD v1.1, bagian 7).
-- Uang disimpan dalam rupiah bulat (integer). Persen disimpan dalam basis 10.000 (70% = 7000).
-- Ledger hanya boleh ditambah. Siklus yang sudah ditutup tidak bisa diubah.

create extension if not exists pgcrypto;

-- =========================================================
-- 1. Sistem: pengguna, chat Telegram, audit
-- =========================================================
create table pengguna (
  id          uuid primary key default gen_random_uuid(),
  auth_id     uuid unique,                       -- auth.users.id (Supabase Auth)
  nama        text not null,
  peran       text not null check (peran in ('pengelola','pengganti','karyawan')),
  aktif       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table chat_telegram (
  id          uuid primary key default gen_random_uuid(),
  chat_id     bigint not null unique,
  nama        text not null,
  peran       text not null check (peran in ('pengelola','karyawan','investor')),
  investor_id uuid,                              -- diisi bila peran = investor
  aktif       boolean not null default true,
  created_at  timestamptz not null default now()
);

create table audit_log (
  id          bigint generated always as identity primary key,
  tabel       text not null,
  record_id   uuid not null,
  aksi        text not null check (aksi in ('create','update','soft_delete','kunci','ganti_peran','koreksi')),
  sebelum     jsonb,
  sesudah     jsonb,
  oleh        uuid,
  waktu       timestamptz not null default now()
);

-- =========================================================
-- 2. Siklus dan pengaturan
-- =========================================================
create table siklus (
  id                      uuid primary key default gen_random_uuid(),
  nama                    text not null,
  tanggal_mulai           date not null,
  tanggal_target_selesai  date,                 -- TODO: isi dari proposal setelah dibaca ulang
  status                  text not null default 'berjalan'
                          check (status in ('berjalan','gagal_total','dibatalkan','ditutup')),
  kebutuhan_modal         bigint not null default 12559000 check (kebutuhan_modal > 0),
  aset_nilai              bigint not null default 2259000 check (aset_nilai >= 0),
  kebutuhan_tunai         bigint generated always as (kebutuhan_modal - aset_nilai) stored,
  pct_cadangan            integer not null default 7000 check (pct_cadangan between 0 and 10000),
  batas_cadangan          bigint not null default 1000000 check (batas_cadangan >= 0),
  pembagian_pemilik       integer not null default 4000 check (pembagian_pemilik = 4000),
  pembagian_pengelola     integer not null default 6000 check (pembagian_pengelola = 6000),
  batas_status_dana       date not null default '2027-02-07',   -- MoU Pasal 4 ayat 1
  persen_minimum_dana     integer not null default 7500 check (persen_minimum_dana = 7500), -- 75%
  batas_penetapan         date not null default '2027-02-10',   -- MoU Pasal 15 ayat 8
  ditutup_at              timestamptz,
  ditutup_oleh            uuid references pengguna(id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- =========================================================
-- 3. Investor dan setoran
-- =========================================================
create table investor (
  id              uuid primary key default gen_random_uuid(),
  siklus_id       uuid not null references siklus(id),
  nama            text not null,
  status          text not null default 'aktif'
                  check (status in ('aktif','ahli_waris','tidak_melunasi')),
  token_read_hash text unique,                  -- hash token tautan read-only (token asli tidak disimpan)
  token_dicabut_at timestamptz,
  catatan         text,                         -- tanpa NIK dan rekening
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table chat_telegram add constraint chat_investor_fk
  foreign key (investor_id) references investor(id);

create table janji_setor (
  id                  uuid primary key default gen_random_uuid(),
  investor_id         uuid not null references investor(id),
  tahap               smallint not null check (tahap between 1 and 3),
  jumlah_janji        bigint not null check (jumlah_janji > 0),
  tanggal_jatuh_tempo date not null,
  unique (investor_id, tahap)
);

create table setoran (
  id          uuid primary key,                -- UUID dari HP (idempotent)
  investor_id uuid not null references investor(id),
  tahap       smallint not null check (tahap between 1 and 3),
  tanggal     date not null,
  jumlah      bigint not null check (jumlah > 0),
  cara_bayar  text not null check (cara_bayar in ('tunai','transfer')),
  kuitansi_no text unique,
  bukti_ref   text,                            -- ID pesan Telegram
  created_at  timestamptz not null default now(),
  created_by  uuid references pengguna(id)
);

-- =========================================================
-- 4. Produk, pembelian, stok
-- =========================================================
create table produk (
  id            uuid primary key default gen_random_uuid(),
  nama          text not null unique,
  satuan_default text not null,
  jenis         text not null check (jenis in ('pupuk','kocor','semprot','lain')),
  deleted_at    timestamptz,
  updated_at    timestamptz not null default now()
);

create table pembelian (
  id           uuid primary key,
  siklus_id    uuid not null references siklus(id),
  tanggal      date not null,
  supplier     text,
  produk_id    uuid not null references produk(id),
  jumlah       numeric(12,3) not null check (jumlah > 0),
  satuan       text not null,
  harga_satuan bigint not null check (harga_satuan >= 0),
  ongkir       bigint not null default 0 check (ongkir >= 0),
  total        bigint generated always as ((round(jumlah * harga_satuan))::bigint + ongkir) stored,
  sumber_dana  text not null check (sumber_dana in ('kas','aset','cadangan')),
  bukti_ref    text,
  created_at   timestamptz not null default now(),
  created_by   uuid references pengguna(id)
);

-- =========================================================
-- 5. Lapangan: petak, aplikasi, pengamatan
-- =========================================================
create table petak (
  id      uuid primary key default gen_random_uuid(),
  siklus_id uuid not null references siklus(id),
  nama    text not null,
  luas_m2 numeric(10,2)
);

create table aplikasi (
  id             uuid primary key,
  siklus_id      uuid not null references siklus(id),
  tanggal        date not null,
  jenis          text not null check (jenis in ('pupuk_dasar','pupuk_susulan','kocor','semprot')),
  petak_id       uuid references petak(id),
  produk_id      uuid not null references produk(id),
  dosis          numeric(12,3),
  satuan_dosis   text,
  volume_air_liter numeric(10,2),
  jumlah_habis   numeric(12,3) not null check (jumlah_habis >= 0),
  operator_id    uuid references pengguna(id),
  cuaca          text check (cuaca in ('cerah','mendung','hujan','angin_kencang')),
  suhu_c         numeric(4,1),
  catatan        text,
  bukti_ref      text,
  created_at     timestamptz not null default now(),
  created_by     uuid references pengguna(id)
);

create table pengamatan (
  id          uuid primary key,
  siklus_id   uuid not null references siklus(id),
  tanggal     date not null,
  petak_id    uuid references petak(id),
  jenis       text not null check (jenis in ('pertumbuhan','hama','penyakit')),
  tingkat     text check (tingkat in ('ringan','sedang','berat')),
  tindakan    text,
  bukti_ref   text,
  created_at  timestamptz not null default now(),
  created_by  uuid references pengguna(id)
);

-- =========================================================
-- 6. Panen dan penjualan
-- =========================================================
create table petikan (
  id            uuid primary key,
  siklus_id     uuid not null references siklus(id),
  tanggal       date not null,
  kg            numeric(12,3) not null check (kg > 0),
  grade         text,
  harga_per_kg  bigint not null check (harga_per_kg >= 0),
  omzet         bigint generated always as ((round(kg * harga_per_kg))::bigint) stored,
  pembeli       text,
  bukti_ref     text,
  periode_id    uuid,                          -- diisi saat rekap
  created_at    timestamptz not null default now(),
  created_by    uuid references pengguna(id)
);

create table penjualan_piutang (
  id           uuid primary key,
  petikan_id   uuid references petikan(id),
  pembeli      text not null,
  jumlah       bigint not null check (jumlah > 0),
  jatuh_tempo  date,
  status       text not null default 'belum' check (status in ('belum','lunas')),
  tanggal_bayar date,
  created_at   timestamptz not null default now()
);

-- =========================================================
-- 7. Tenaga kerja
-- =========================================================
create table pekerja (
  id           uuid primary key default gen_random_uuid(),
  siklus_id    uuid not null references siklus(id),
  nama         text,                           -- boleh kosong: "Pekerja n"
  status       text not null check (status in ('harian','borongan')),
  upah_default bigint not null default 55000 check (upah_default >= 0),
  deleted_at   timestamptz
);

create table absensi (
  id            uuid primary key,
  pekerja_id    uuid not null references pekerja(id),
  tanggal       date not null,
  kegiatan      text,
  jumlah_hari   numeric(4,2) not null check (jumlah_hari > 0),
  upah          bigint not null check (upah >= 0),
  status_bayar  text not null default 'belum' check (status_bayar in ('belum','lunas')),
  created_at    timestamptz not null default now(),
  created_by    uuid references pengguna(id)
);

-- =========================================================
-- 8. Pengeluaran dan cadangan
-- =========================================================
create table periode (
  id                    uuid primary key default gen_random_uuid(),
  siklus_id             uuid not null references siklus(id),
  nomor                 integer not null check (nomor >= 1),
  tanggal               date not null,
  kas_tersedia          bigint not null default 0,
  cadangan_masuk        bigint not null default 0,
  pengeluaran_cadangan  bigint not null default 0,
  pengembalian_modal    bigint not null default 0,
  laba_periode          bigint not null default 0,
  sisa_modal            bigint not null default 0,
  status                text not null default 'draft' check (status in ('draft','dikunci')),
  alasan_tunda          text,
  bukti_tunda_ref       text,
  created_at            timestamptz not null default now(),
  unique (siklus_id, nomor)
);

alter table petikan add constraint petikan_periode_fk foreign key (periode_id) references periode(id);

create table periode_bagian (
  id           uuid primary key default gen_random_uuid(),
  periode_id   uuid not null references periode(id),
  pihak        text not null,                  -- 'pengelola' | 'aset' | 'investor:<uuid>'
  investor_id  uuid references investor(id),
  modal_awal   bigint not null default 0,
  pembayaran   bigint not null default 0,
  akumulasi    bigint not null default 0,
  sisa_modal   bigint not null default 0,
  bagian_laba  bigint not null default 0
);

create table pengeluaran (
  id              uuid primary key,
  siklus_id       uuid not null references siklus(id),
  tanggal         date not null,
  kategori        text not null check (kategori in ('bibit','pupuk_dasar','pupuk_susulan','pupuk_daun','obat','tenaga_kerja','lain')),
  barang_jasa     text not null,
  jumlah          numeric(12,3),
  satuan          text,
  harga_satuan    bigint,
  ongkir          bigint not null default 0 check (ongkir >= 0),
  total           bigint not null check (total >= 0),
  sumber_dana     text not null check (sumber_dana in ('kas','aset','cadangan')),
  status_anggaran text not null default 'dalam_pagu'
                  check (status_anggaran in ('dalam_pagu','disetujui','belum_disetujui')),
  persetujuan_ref text,                        -- wajib bila disetujui (MoU Pasal 5)
  bukti_ref       text,
  periode_id      uuid references periode(id),
  created_at      timestamptz not null default now(),
  created_by      uuid references pengguna(id),
  constraint persetujuan_wajib check (status_anggaran <> 'disetujui' or persetujuan_ref is not null)
);

create table cadangan_mutasi (
  id            uuid primary key,
  siklus_id     uuid not null references siklus(id),
  periode_id    uuid references periode(id),
  tanggal       date not null,
  jenis         text not null check (jenis in ('masuk','keluar')),
  jumlah        bigint not null check (jumlah > 0),
  saldo_sesudah bigint not null check (saldo_sesudah >= 0),
  pengeluaran_id uuid references pengeluaran(id),
  keterangan    text,
  created_at    timestamptz not null default now()
);

create table talangan (
  id              uuid primary key,
  siklus_id       uuid not null references siklus(id),
  pemberi         text not null,
  tanggal         date not null,
  jumlah          bigint not null check (jumlah > 0),
  tujuan          text not null,
  persetujuan_ref text not null,               -- wajib (MoU Pasal 14 ayat 1)
  status          text not null default 'belum_lunas' check (status in ('belum_lunas','lunas')),
  tanggal_lunas   date,
  created_at      timestamptz not null default now()
);

create table talangan_pelunasan (
  id           uuid primary key,
  talangan_id  uuid not null references talangan(id),
  periode_id   uuid not null references periode(id),
  jumlah       bigint not null check (jumlah > 0)
);

-- =========================================================
-- 9. Penghentian panen dan gagal total
-- =========================================================
create table penghentian (
  id          uuid primary key,
  siklus_id   uuid not null references siklus(id),
  tanggal     date not null,
  keputusan   text not null check (keputusan in ('lanjut','hentikan')),
  alasan      text,
  dibuat_oleh uuid references pengguna(id),
  created_at  timestamptz not null default now()
);

create table gagal_total_catatan (
  id          uuid primary key,
  siklus_id   uuid not null references siklus(id),
  tanggal     date not null,
  alasan      text not null,
  sisa_kas    bigint not null default 0,
  sisa_stok_nilai bigint not null default 0,
  created_at  timestamptz not null default now()
);

-- =========================================================
-- 10. Trigger: ledger hanya boleh ditambah, siklus tertutup dikunci
-- =========================================================
create or replace function tolak_ubah_ledger() returns trigger language plpgsql as $$
begin
  raise exception 'Data ledger tidak boleh diubah atau dihapus. Gunakan entri koreksi.';
end $$;

create trigger ledger_setoran before update or delete on setoran for each row execute function tolak_ubah_ledger();
create trigger ledger_pembelian before update or delete on pembelian for each row execute function tolak_ubah_ledger();
create trigger ledger_aplikasi before update or delete on aplikasi for each row execute function tolak_ubah_ledger();
create trigger ledger_petikan before update or delete on petikan for each row execute function tolak_ubah_ledger();
create trigger ledger_pengeluaran before update or delete on pengeluaran for each row execute function tolak_ubah_ledger();
create trigger ledger_cadangan before update or delete on cadangan_mutasi for each row execute function tolak_ubah_ledger();
create trigger ledger_talangan before update or delete on talangan for each row execute function tolak_ubah_ledger();

create or replace function tolak_siklus_ditutup() returns trigger language plpgsql as $$
begin
  if old.status = 'ditutup' and new is distinct from old then
    raise exception 'Siklus sudah ditutup dan dikunci.';
  end if;
  return new;
end $$;
create trigger kunci_siklus before update on siklus for each row execute function tolak_siklus_ditutup();

-- =========================================================
-- 11. Keamanan (RLS)
-- =========================================================
create or replace function is_pengelola() returns boolean language sql stable security definer as $$
  select exists (
    select 1 from pengguna
    where auth_id = auth.uid() and aktif and peran in ('pengelola','pengganti')
  );
$$;

create or replace function is_karyawan() returns boolean language sql stable security definer as $$
  select exists (
    select 1 from pengguna
    where auth_id = auth.uid() and aktif and peran in ('pengelola','pengganti','karyawan')
  );
$$;

alter table pengguna enable row level security;
alter table chat_telegram enable row level security;
alter table audit_log enable row level security;
alter table siklus enable row level security;
alter table investor enable row level security;
alter table janji_setor enable row level security;
alter table setoran enable row level security;
alter table produk enable row level security;
alter table pembelian enable row level security;
alter table petak enable row level security;
alter table aplikasi enable row level security;
alter table pengamatan enable row level security;
alter table petikan enable row level security;
alter table penjualan_piutang enable row level security;
alter table pekerja enable row level security;
alter table absensi enable row level security;
alter table periode enable row level security;
alter table periode_bagian enable row level security;
alter table pengeluaran enable row level security;
alter table cadangan_mutasi enable row level security;
alter table talangan enable row level security;
alter table talangan_pelunasan enable row level security;
alter table penghentian enable row level security;
alter table gagal_total_catatan enable row level security;

-- Pengelola: akses penuh ke data operasional
create policy pengelola_all on siklus for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on investor for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on janji_setor for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on setoran for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on pembelian for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on produk for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on petikan for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on penjualan_piutang for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on periode for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on periode_bagian for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on pengeluaran for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on cadangan_mutasi for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on talangan for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on talangan_pelunasan for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on penghentian for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on gagal_total_catatan for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on pekerja for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on petak for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on pengguna for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_all on chat_telegram for all using (is_pengelola()) with check (is_pengelola());
create policy pengelola_read_audit on audit_log for select using (is_pengelola());

-- Karyawan: hanya input lapangan dan absensi, tidak melihat keuangan
create policy karyawan_aplikasi on aplikasi for all using (is_karyawan()) with check (is_karyawan());
create policy karyawan_pengamatan on pengamatan for all using (is_karyawan()) with check (is_karyawan());
create policy karyawan_absensi on absensi for all using (is_karyawan()) with check (is_karyawan());

-- Investor: tidak ada akses langsung. Data dibaca lewat Edge Function (service role) dengan token.
-- Bot: memakai service role di Edge Function, jadi RLS tidak berlaku untuk bot.

-- =========================================================
-- 12. Indeks dasar
-- =========================================================
create index on setoran (investor_id, tahap);
create index on pembelian (siklus_id, tanggal);
create index on aplikasi (siklus_id, tanggal);
create index on petikan (siklus_id, tanggal);
create index on pengeluaran (siklus_id, tanggal);
create index on cadangan_mutasi (siklus_id, tanggal);
create index on periode (siklus_id, nomor);
create index on audit_log (tabel, record_id);
