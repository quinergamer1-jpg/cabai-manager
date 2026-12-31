-- Simpan penutupan, rincian pemilik, pelepasan cadangan dan penguncian siklus
-- sebagai satu transaksi database. Tidak menghapus penutupan atau ledger lama.
create or replace function public.tutup_siklus_terpadu(
  p_siklus uuid,
  p_penutupan jsonb,
  p_porsi jsonb,
  p_aset jsonb,
  p_cadangan jsonb,
  p_pengguna uuid
) returns uuid language plpgsql set search_path=public as $$
declare
  s public.siklus%rowtype;
  v_id uuid := gen_random_uuid();
  v_aset_id uuid;
  b jsonb;
  v_total_cad bigint;
  v_aset_pengelola bigint;
  v_aset_investor bigint;
  v_setoran bigint;
  v_porsi_aset bigint;
  v_porsi_setoran bigint;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_penutupan)<>'object' or jsonb_typeof(p_porsi)<>'array' or
     jsonb_typeof(p_cadangan)<>'array' then raise exception 'Rincian penutupan tidak valid'; end if;
  select * into s from public.siklus where id=p_siklus for update;
  if not found or s.ditutup_at is not null then raise exception 'Siklus tidak aktif atau sudah ditutup'; end if;
  if exists(select 1 from public.penutupan where siklus_id=p_siklus) then
    raise exception 'Penutupan siklus sudah tercatat; riwayat tidak dihapus atau ditimpa';
  end if;
  select coalesce(sum((x->>'jumlah')::bigint),0) into v_total_cad from jsonb_array_elements(p_cadangan) x;
  if v_total_cad<>(p_penutupan->>'saldo_cadangan')::bigint then
    raise exception 'Rincian cadangan per akun tidak sama dengan saldo penutupan';
  end if;
  if exists(select 1 from jsonb_array_elements(p_cadangan) x
    where (x->>'siklus_id')::uuid<>p_siklus or coalesce((x->>'jumlah')::bigint,0)<=0 or nullif(x->>'akun_id','') is null) then
    raise exception 'Rincian cadangan penutupan tidak valid';
  end if;
  select coalesce(sum(nilai),0) into v_aset_pengelola from public.kontribusi_non_tunai
    where siklus_id=p_siklus and investor_id is null;
  if v_aset_pengelola<>coalesce((p_aset->>'modal_non_tunai')::bigint,0) then
    raise exception 'Nilai aset Pengelola pada penutupan tidak sama dengan ledger kontribusi';
  end if;
  select coalesce(sum(nilai),0) into v_aset_investor from public.kontribusi_non_tunai
    where siklus_id=p_siklus and investor_id is not null;
  select coalesce(sum(jumlah),0) into v_setoran from public.setoran st
    join public.investor i on i.id=st.investor_id where i.siklus_id=p_siklus;
  select coalesce(sum((x->>'kontribusi_non_tunai')::bigint),0),
         coalesce(sum((x->>'setoran')::bigint),0)
    into v_porsi_aset,v_porsi_setoran from jsonb_array_elements(p_porsi) x;
  if v_aset_investor<>v_porsi_aset or v_setoran<>v_porsi_setoran then
    raise exception 'Rincian kontribusi investor pada penutupan tidak sama dengan ledger';
  end if;
  insert into public.penutupan(
    id,siklus_id,oleh,total_modal,total_beli,total_keluar,total_omzet,total_kg,saldo_cadangan,
    cadangan_untuk_modal,cadangan_sisa,sisa_modal_sebelum,sisa_modal_akhir,stok_keputusan,
    stok_estimasi,stok_nilai,stok_untuk_modal,stok_untuk_laba,total_laba_periode,laba_bersih,
    hak_investor_total,hak_pengelola_total,keputusan_piutang,keputusan_upah,keputusan_talangan
  ) values (
    v_id,p_siklus,p_pengguna,(p_penutupan->>'total_modal')::bigint,(p_penutupan->>'total_beli')::bigint,
    (p_penutupan->>'total_keluar')::bigint,(p_penutupan->>'total_omzet')::bigint,(p_penutupan->>'total_kg')::numeric,
    (p_penutupan->>'saldo_cadangan')::bigint,(p_penutupan->>'cadangan_untuk_modal')::bigint,
    (p_penutupan->>'cadangan_sisa')::bigint,(p_penutupan->>'sisa_modal_sebelum')::bigint,
    (p_penutupan->>'sisa_modal_akhir')::bigint,p_penutupan->>'stok_keputusan',
    nullif(p_penutupan->>'stok_estimasi','')::bigint,nullif(p_penutupan->>'stok_nilai','')::bigint,
    (p_penutupan->>'stok_untuk_modal')::bigint,(p_penutupan->>'stok_untuk_laba')::bigint,
    (p_penutupan->>'total_laba_periode')::bigint,(p_penutupan->>'laba_bersih')::bigint,
    (p_penutupan->>'hak_investor_total')::bigint,(p_penutupan->>'hak_pengelola_total')::bigint,
    p_penutupan->>'keputusan_piutang',p_penutupan->>'keputusan_upah',p_penutupan->>'keputusan_talangan'
  );
  if p_aset is not null and jsonb_typeof(p_aset)='object' then
    if coalesce((p_aset->>'modal_non_tunai')::bigint,0)>0 then
      insert into public.penutupan_aset_pengelola(penutupan_id,siklus_id,modal_non_tunai,hak_modal,bagian_laba)
      values(v_id,p_siklus,(p_aset->>'modal_non_tunai')::bigint,(p_aset->>'hak_modal')::bigint,(p_aset->>'bagian_laba')::bigint);
    end if;
  end if;
  for b in select value from jsonb_array_elements(p_porsi) loop
    if not exists(select 1 from public.investor where id=(b->>'investor_id')::uuid and siklus_id=p_siklus) then
      raise exception 'Investor penutupan tidak cocok dengan siklus';
    end if;
    if coalesce((b->>'setoran')::bigint,0)<>(select coalesce(sum(jumlah),0) from public.setoran where investor_id=(b->>'investor_id')::uuid)
       or coalesce((b->>'kontribusi_non_tunai')::bigint,0)<>(select coalesce(sum(nilai),0) from public.kontribusi_non_tunai where siklus_id=p_siklus and investor_id=(b->>'investor_id')::uuid) then
      raise exception 'Kontribusi investor tidak cocok dengan ledger';
    end if;
    insert into public.penutupan_porsi(
      penutupan_id,investor_id,investor_nama,setoran,kontribusi_non_tunai,porsi_bps,hak_anda,
      hak_modal,hak_laba,modal_kembali,bagian_laba
    ) values(v_id,(b->>'investor_id')::uuid,b->>'investor_nama',(b->>'setoran')::bigint,
      coalesce((b->>'kontribusi_non_tunai')::bigint,0),(b->>'porsi_bps')::integer,
      (b->>'hak_anda')::bigint,(b->>'hak_modal')::bigint,(b->>'hak_laba')::bigint,
      (b->>'modal_kembali')::bigint,(b->>'bagian_laba')::bigint);
  end loop;
  for b in select value from jsonb_array_elements(p_cadangan) loop
    perform 1 from public.akun_dana where id=(b->>'akun_id')::uuid and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun cadangan penutupan tidak aktif'; end if;
    insert into public.cadangan_mutasi(id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah,akun_id,keterangan,created_by)
      values(coalesce(nullif(b->>'id','')::uuid,gen_random_uuid()),p_siklus,(b->>'tanggal')::date,'keluar',
        (b->>'jumlah')::bigint,(b->>'saldo_sesudah')::bigint,(b->>'akun_id')::uuid,
        'Penutupan siklus — cadangan dialokasikan ke modal & laba',p_pengguna);
  end loop;
  update public.siklus set status='ditutup',ditutup_at=now(),ditutup_oleh=p_pengguna,
    stok_akhir_keputusan=p_penutupan->>'stok_keputusan',
    stok_akhir_estimasi=nullif(p_penutupan->>'stok_estimasi','')::bigint,
    stok_akhir_nilai=nullif(p_penutupan->>'stok_nilai','')::bigint,
    stok_akhir_harga_jual=nullif(p_penutupan->>'stok_harga_jual','')::bigint
    where id=p_siklus and ditutup_at is null;
  if not found then raise exception 'Siklus berubah saat penutupan'; end if;
  begin
    insert into public.audit_log(tabel,record_id,aksi,sesudah,oleh)
      values('siklus',p_siklus,'kunci',p_penutupan,p_pengguna);
  exception when undefined_table or undefined_column then
    null;
  end;
  return v_id;
end;
$$;
notify pgrst,'reload schema';
