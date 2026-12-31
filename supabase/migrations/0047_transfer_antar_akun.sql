-- Kedua mutasi transfer dicatat dalam satu transaksi PostgreSQL.
create or replace function public.catat_transfer_antar_akun(
  p_dari uuid, p_ke uuid, p_jumlah bigint, p_siklus uuid,
  p_tanggal date, p_pengguna uuid, p_catatan text, p_admin bigint default 0
) returns uuid
language plpgsql
as $$
declare
  v_ref uuid := gen_random_uuid();
  v_dari text;
  v_ke text;
begin
  if p_dari = p_ke or p_jumlah <= 0 or p_admin < 0 then
    raise exception 'Akun dan nominal transfer tidak valid';
  end if;
  select nama into v_dari from public.akun_dana where id = p_dari and aktif and deleted_at is null;
  select nama into v_ke from public.akun_dana where id = p_ke and aktif and deleted_at is null;
  if v_dari is null or v_ke is null then
    raise exception 'Akun transfer tidak tersedia';
  end if;
  insert into public.kas_keluar
    (id, siklus_id, tanggal, tujuan, referensi_id, jumlah, akun_id, keterangan, created_by)
  values (gen_random_uuid(), p_siklus, p_tanggal, 'transfer_antar_akun', v_ref,
    p_jumlah, p_dari, 'Transfer ke ' || v_ke || coalesce(' · ' || nullif(trim(p_catatan), ''), ''), p_pengguna);
  insert into public.kas_masuk
    (id, siklus_id, tanggal, sumber, referensi_id, jumlah, akun_id, keterangan, created_by)
  values (gen_random_uuid(), p_siklus, p_tanggal, 'transfer_antar_akun', v_ref,
    p_jumlah, p_ke, 'Transfer dari ' || v_dari || coalesce(' · ' || nullif(trim(p_catatan), ''), ''), p_pengguna);
  if p_admin > 0 then
    insert into public.kas_keluar
      (id, siklus_id, tanggal, tujuan, referensi_id, jumlah, akun_id, keterangan, created_by)
    values (gen_random_uuid(), p_siklus, p_tanggal, 'biaya_admin_transfer', v_ref,
      p_admin, p_dari, 'Biaya admin transfer ke ' || v_ke, p_pengguna);
  end if;
  return v_ref;
end;
$$;
