-- Catatan pemeriksaan saldo, tidak mengubah saldo atau ledger.
create table if not exists public.rekonsiliasi_akun (
  id uuid primary key,
  akun_id uuid not null references public.akun_dana(id),
  tanggal date not null,
  saldo_catatan bigint not null,
  saldo_aktual bigint not null check (saldo_aktual >= 0),
  catatan text,
  created_by uuid references public.pengguna(id),
  created_at timestamptz not null default now()
);
alter table public.rekonsiliasi_akun enable row level security;
create policy pengelola_baca_tambah on public.rekonsiliasi_akun
  for all using (public.is_pengelola()) with check (public.is_pengelola());
