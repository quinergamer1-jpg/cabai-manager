-- 0020_penutupan_bayar.sql
-- Fase C: pembayaran penutupan per investor.
-- hak_modal/hak_laba = hak akhir per jenis; *_terbayar = kumulatif yang sudah dibayar
-- lewat kas_keluar (tujuan 'penutupan_modal' / 'penutupan_laba').
-- Sisa kewajiban = hak - sudah_terima_sebelum_tutup - terbayar.

alter table penutupan_porsi
  add column if not exists hak_modal bigint not null default 0,
  add column if not exists hak_laba bigint not null default 0,
  add column if not exists modal_terbayar bigint not null default 0,
  add column if not exists laba_terbayar bigint not null default 0;

-- Pembayaran penutupan mengubah *_terbayar
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'penutupan_porsi' and policyname = 'penutupan_porsi_update'
  ) then
    create policy penutupan_porsi_update on penutupan_porsi
      for update using (true) with check (true);
  end if;
end $$;
