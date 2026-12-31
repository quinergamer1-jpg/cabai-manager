-- Catat hak modal dan laba yang berasal dari kontribusi non-tunai pengelola.
create table if not exists public.penutupan_aset_pengelola (
  id uuid primary key default gen_random_uuid(),
  penutupan_id uuid not null unique references public.penutupan(id),
  siklus_id uuid not null references public.siklus(id),
  modal_non_tunai bigint not null check (modal_non_tunai >= 0),
  hak_modal bigint not null check (hak_modal >= 0),
  bagian_laba bigint not null check (bagian_laba >= 0),
  created_at timestamptz not null default now()
);
alter table public.penutupan_aset_pengelola enable row level security;
drop policy if exists pengelola_all on public.penutupan_aset_pengelola;
create policy pengelola_all on public.penutupan_aset_pengelola for all
  using (public.is_pengelola()) with check (public.is_pengelola());
notify pgrst, 'reload schema';
