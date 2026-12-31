-- Catatan petikan, penerimaan, piutang, biaya, upah, dan absensi atomik.
create or replace function public.simpan_petikan_terpadu(
  p_petikan jsonb,
  p_penerimaan jsonb,
  p_jatuh_tempo date,
  p_admin jsonb,
  p_biaya jsonb,
  p_hutang jsonb,
  p_absensi jsonb
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  r jsonb;
  a record;
  v_siklus uuid;
  v_petikan uuid;
  v_omzet bigint;
  v_terima bigint := 0;
  v_admin bigint := 0;
  v_akun uuid;
  v_tersedia bigint;
  v_id uuid;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_petikan)<>'array' or jsonb_array_length(p_petikan)=0 or
     jsonb_typeof(p_penerimaan)<>'array' or jsonb_typeof(p_biaya)<>'array' or
     jsonb_typeof(p_absensi)<>'array' then
    raise exception 'Data petikan tidak lengkap';
  end if;
  v_siklus := (p_petikan->0->>'siklus_id')::uuid;
  v_petikan := (p_petikan->0->>'id')::uuid;
  if v_siklus is null or v_petikan is null then raise exception 'Siklus dan petikan wajib ada'; end if;
  if exists(select 1 from jsonb_array_elements(p_petikan) x
    where (x->>'siklus_id')::uuid<>v_siklus or (x->>'tanggal')::date<>(p_petikan->0->>'tanggal')::date or
      coalesce((x->>'kg')::numeric,0)<=0 or coalesce((x->>'harga_per_kg')::bigint,-1)<0) then
    raise exception 'Baris petikan berbeda siklus/tanggal atau berat dan harga tidak valid';
  end if;
  perform 1 from public.siklus where id=v_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak tersedia atau sudah ditutup'; end if;

  -- Akun keluar dikunci dulu dalam urutan konsisten.
  for a in
    select akun_id from (
      select distinct nullif(x->>'akun_id','')::uuid akun_id from jsonb_array_elements(p_biaya) x
        where x->>'sumber_dana' in ('kas','cadangan')
      union select case when coalesce((p_admin->>'jumlah')::bigint,0)>0
        then nullif(p_admin->>'akun_id','')::uuid else null end
    ) q where akun_id is not null order by akun_id
  loop
    perform 1 from public.akun_dana where id=a.akun_id and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun pengeluaran tidak aktif'; end if;
  end loop;
  for a in
    select akun_id,sum(jumlah)::bigint jumlah from (
      select (x->>'akun_id')::uuid akun_id,(x->>'total')::bigint jumlah
        from jsonb_array_elements(p_biaya) x where x->>'sumber_dana'='kas'
      union all
      select nullif(p_admin->>'akun_id','')::uuid,(p_admin->>'jumlah')::bigint
        where coalesce((p_admin->>'jumlah')::bigint,0)>0
    ) q group by akun_id
  loop
    select coalesce(tersedia,0) into v_tersedia from public.saldo_dana_siklus
      where akun_id=a.akun_id and siklus_id=v_siklus;
    if coalesce(v_tersedia,0)<a.jumlah then raise exception 'Saldo siklus tidak cukup untuk biaya panen'; end if;
  end loop;
  for a in
    select (x->>'akun_id')::uuid akun_id,sum((x->>'total')::bigint)::bigint jumlah
      from jsonb_array_elements(p_biaya) x where x->>'sumber_dana'='cadangan'
      group by (x->>'akun_id')::uuid
  loop
    perform public.periksa_pemakaian_cadangan(v_siklus,a.akun_id,a.jumlah::bigint);
  end loop;

  insert into public.petikan(id,siklus_id,petak_id,tanggal,kg,grade,harga_per_kg,pembeli,created_by)
    select (x->>'id')::uuid,(x->>'siklus_id')::uuid,nullif(x->>'petak_id','')::uuid,
      (x->>'tanggal')::date,(x->>'kg')::numeric,x->>'grade',(x->>'harga_per_kg')::bigint,
      nullif(x->>'pembeli',''),nullif(x->>'created_by','')::uuid
    from jsonb_array_elements(p_petikan) x;
  select coalesce(sum(omzet),0) into v_omzet from public.petikan
    where id in (select (x->>'id')::uuid from jsonb_array_elements(p_petikan) x);

  for r in select value from jsonb_array_elements(p_penerimaan) loop
    v_id := nullif(r->>'id','')::uuid;
    v_akun := nullif(r->>'akun_id','')::uuid;
    if coalesce((r->>'jumlah')::bigint,0)<=0 or v_akun is null or r->>'metode' not in ('tunai','transfer') then
      raise exception 'Bagian penerimaan tidak valid';
    end if;
    if not (((r->>'metode'='tunai') and exists(select 1 from public.akun_dana where id=v_akun and aktif and deleted_at is null and jenis='kas')) or
       ((r->>'metode'='transfer') and exists(select 1 from public.akun_dana where id=v_akun and aktif and deleted_at is null and jenis<>'kas'))) then
      raise exception 'Akun penerimaan tidak sesuai metode';
    end if;
    v_terima := v_terima+(r->>'jumlah')::bigint;
    insert into public.kas_masuk(id,siklus_id,tanggal,sumber,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
      values(coalesce(v_id,gen_random_uuid()),v_siklus,(p_petikan->0->>'tanggal')::date,
        'penjualan_tunai',v_petikan,(r->>'jumlah')::bigint,r->>'metode',v_akun,
        'Penerimaan penjualan panen',nullif(p_petikan->0->>'created_by','')::uuid);
  end loop;
  if v_terima>v_omzet then raise exception 'Penerimaan melebihi omzet panen'; end if;
  if v_omzet>v_terima then
    insert into public.penjualan_piutang(id,siklus_id,petikan_id,pembeli,jumlah,jatuh_tempo,status)
      values(gen_random_uuid(),v_siklus,v_petikan,
        coalesce(nullif(p_petikan->0->>'pembeli',''),'Pembeli'),v_omzet-v_terima,p_jatuh_tempo,'belum');
  end if;

  v_admin := coalesce((p_admin->>'jumlah')::bigint,0);
  if v_admin<0 then raise exception 'Biaya admin tidak valid'; end if;
  if v_admin>0 then
    v_akun := nullif(p_admin->>'akun_id','')::uuid;
    if v_akun is null then raise exception 'Akun biaya admin wajib dipilih'; end if;
    select coalesce(tersedia,0) into v_tersedia from public.saldo_dana_siklus
      where akun_id=v_akun and siklus_id=v_siklus;
    if coalesce(v_tersedia,0)<v_admin then raise exception 'Saldo biaya admin tidak cukup'; end if;
    insert into public.pengeluaran(id,siklus_id,tanggal,kategori,barang_jasa,total,sumber_dana,akun_id,metode,status_anggaran,created_by)
      values(coalesce(nullif(p_admin->>'id','')::uuid,gen_random_uuid()),v_siklus,
        (p_petikan->0->>'tanggal')::date,'lain','Biaya admin penerimaan panen',v_admin,'kas',v_akun,
        case when (select jenis='kas' from public.akun_dana where id=v_akun) then 'tunai' else 'transfer' end,
        'dalam_pagu',nullif(p_petikan->0->>'created_by','')::uuid);
  end if;

  if jsonb_array_length(p_biaya)>0 then
    if exists(select 1 from jsonb_array_elements(p_biaya) x
      where (x->>'siklus_id')::uuid<>v_siklus or coalesce((x->>'total')::bigint,0)<=0 or
        x->>'sumber_dana' not in ('kas','cadangan') or
        (x->>'sumber_dana'='kas' and not (
          ((x->>'metode'='tunai') and exists(select 1 from public.akun_dana akunx where akunx.id=(x->>'akun_id')::uuid and akunx.jenis='kas')) or
          ((x->>'metode'='transfer') and exists(select 1 from public.akun_dana akunx where akunx.id=(x->>'akun_id')::uuid and akunx.jenis<>'kas'))
        )) or (x->>'sumber_dana'='cadangan' and x->>'metode' is not null)) then
      raise exception 'Rincian biaya panen tidak valid';
    end if;
    perform public.simpan_pengeluaran_akun(p_biaya);
  end if;
  if p_hutang is not null and coalesce((p_hutang->>'jumlah')::bigint,0)>0 then
    if nullif(trim(p_hutang->>'pihak'),'') is null then raise exception 'Pihak utang wajib diisi'; end if;
    insert into public.utang(id,siklus_id,tanggal,pihak,jenis,barang_jasa,jumlah,keterangan,
      referensi_tabel,referensi_id,status,created_by)
    values(coalesce(nullif(p_hutang->>'id','')::uuid,gen_random_uuid()),v_siklus,
      (p_petikan->0->>'tanggal')::date,nullif(p_hutang->>'pihak',''),
      coalesce(p_hutang->>'jenis','jasa'),p_hutang->>'barang_jasa',(p_hutang->>'jumlah')::bigint,
      p_hutang->>'keterangan','petikan',v_petikan,'belum_lunas',nullif(p_petikan->0->>'created_by','')::uuid);
  end if;
  if jsonb_array_length(p_absensi)>0 then
    insert into public.absensi(id,siklus_id,pekerja_id,petak_id,petikan_id,jenis_kegiatan,kg_pekerja,
      tanggal,kegiatan,jumlah_hari,upah,status_bayar,created_by)
    select (x->>'id')::uuid,(x->>'siklus_id')::uuid,(x->>'pekerja_id')::uuid,
      nullif(x->>'petak_id','')::uuid,(x->>'petikan_id')::uuid,x->>'jenis_kegiatan',
      nullif(x->>'kg_pekerja','')::numeric,(x->>'tanggal')::date,x->>'kegiatan',
      (x->>'jumlah_hari')::numeric,(x->>'upah')::bigint,x->>'status_bayar',
      nullif(x->>'created_by','')::uuid from jsonb_array_elements(p_absensi) x;
  end if;
  return v_petikan;
end;
$$;
notify pgrst, 'reload schema';
