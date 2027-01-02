-- Aktifkan penguncian saldo lintas siklus setelah pemeriksaan rekonsiliasi.
-- Fungsi ini menolak aktivasi bila ada arus tanpa akun, lokasi cadangan belum lengkap,
-- saldo akun/siklus/cadangan negatif, atau alokasi melewati saldo fisik.
-- Karena migration berjalan dalam satu transaksi, kegagalan membatalkan migration utuh.
do $$
begin
  perform public.aktifkan_kontrol_dana_siklus();
end;
$$;

do $$
begin
  if not exists (
    select 1 from public.kontrol_dana_siklus where id = true and aktif = true
  ) then
    raise exception 'Kontrol saldo siklus belum aktif setelah pemeriksaan';
  end if;
end;
$$;

notify pgrst, 'reload schema';
