-- Catat ukuran sampel pemeriksaan hama/penyakit agar persentase terdampak
-- berasal dari data lapangan yang dimasukkan, bukan dari asumsi jumlah petak.
alter table public.pengamatan
  add column if not exists jumlah_diperiksa integer,
  add column if not exists jumlah_terdampak integer;

do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'pengamatan_sampel_pasangan_ck'
      and conrelid = 'public.pengamatan'::regclass
  ) then
    alter table public.pengamatan add constraint pengamatan_sampel_pasangan_ck check (
      (num_nonnulls(jumlah_diperiksa, jumlah_terdampak) = 0)
      or (num_nonnulls(jumlah_diperiksa, jumlah_terdampak) = 2
          and jenis in ('hama','penyakit') and jumlah_diperiksa > 0
          and jumlah_terdampak >= 0 and jumlah_terdampak <= jumlah_diperiksa)
    );
  end if;
end $$;

notify pgrst, 'reload schema';
