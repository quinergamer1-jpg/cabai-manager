-- 0019_penutupan.sql
-- Fase B tutup siklus: simpan hasil hitungan final saat siklus dikunci.
-- Data ini menjadi sumber kebenaran "final" untuk link investor
-- (menggantikan proyeksi yang dihitung ulang).

create table if not exists penutupan (
  id                    uuid primary key default gen_random_uuid(),
  siklus_id             uuid not null unique references siklus(id),
  ditutup_at            timestamptz not null default now(),
  oleh                  uuid references pengguna(id),
  total_modal           bigint not null default 0,
  total_beli            bigint not null default 0,
  total_keluar          bigint not null default 0,
  total_omzet           bigint not null default 0,
  total_kg              numeric(14,3) not null default 0,
  saldo_cadangan        bigint not null default 0,
  cadangan_untuk_modal  bigint not null default 0,
  cadangan_sisa         bigint not null default 0,
  sisa_modal_sebelum    bigint not null default 0,
  sisa_modal_akhir      bigint not null default 0,
  stok_keputusan        text check (stok_keputusan in ('bagi_hasil','jual_pengelola','pakai_berikut')),
  stok_estimasi         bigint,
  stok_nilai            bigint,
  stok_untuk_modal      bigint not null default 0,
  stok_untuk_laba       bigint not null default 0,
  total_laba_periode    bigint not null default 0,
  laba_bersih           bigint not null default 0,
  hak_investor_total    bigint not null default 0,
  hak_pengelola_total   bigint not null default 0,
  keputusan_piutang     text,
  keputusan_upah        text,
  keputusan_talangan    text,
  created_at            timestamptz not null default now()
);

create table if not exists penutupan_porsi (
  id              uuid primary key default gen_random_uuid(),
  penutupan_id    uuid not null references penutupan(id) on delete cascade,
  investor_id     uuid not null references investor(id),
  investor_nama   text not null,
  setoran         bigint not null default 0,
  porsi_bps       integer not null default 0,
  hak_anda        bigint not null default 0,   -- estimasi hak akhir investor ini (modal + bagian laba)
  modal_kembali   bigint not null default 0,   -- sudah diterima sebelumnya (periode_bagian)
  bagian_laba     bigint not null default 0,   -- sudah dibagikan sebelumnya
  created_at      timestamptz not null default now(),
  unique (penutupan_id, investor_id)
);

alter table penutupan enable row level security;
alter table penutupan_porsi enable row level security;

-- Aplikasi pakai service role / pengguna terautentikasi; investor link baca lewat Edge Function.
create policy "penutupan_baca" on penutupan for select using (true);
create policy "penutupan_tulis" on penutupan for insert with check (true);
create policy "penutupan_porsi_baca" on penutupan_porsi for select using (true);
create policy "penutupan_porsi_tulis" on penutupan_porsi for insert with check (true);
