-- Simpan absensi operasional, pengeluaran multi-akun, dan hutang dalam satu transaksi.
create or replace function public.simpan_operasional_terpadu(
  p_absensi jsonb,
  p_pengeluaran jsonb,
  p_utang jsonb
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_siklus uuid;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_absensi)<>'array' or jsonb_typeof(p_pengeluaran)<>'array'
     or jsonb_typeof(p_utang)<>'array'
     or (jsonb_array_length(p_absensi)=0 and jsonb_array_length(p_pengeluaran)=0 and jsonb_array_length(p_utang)=0) then
    raise exception 'Rincian operasional tidak valid';
  end if;
  v_siklus := coalesce(
    nullif(p_absensi->0->>'siklus_id','')::uuid,
    nullif(p_pengeluaran->0->>'siklus_id','')::uuid,
    nullif(p_utang->0->>'siklus_id','')::uuid
  );
  if v_siklus is null then raise exception 'Siklus operasional wajib diisi'; end if;
  perform 1 from public.siklus where id=v_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak tersedia atau sudah ditutup'; end if;
  if exists(select 1 from jsonb_array_elements(p_absensi) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(x->>'tanggal','')::date is null
       or coalesce(nullif(x->>'upah','')::bigint,-1)<0)
     or exists(select 1 from jsonb_array_elements(p_pengeluaran) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(x->>'akun_id','')::uuid is null
       or coalesce(nullif(x->>'total','')::bigint,0)<=0
       or x->>'sumber_dana' not in ('kas','cadangan'))
     or exists(select 1 from jsonb_array_elements(p_utang) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(trim(x->>'pihak'),'') is null
       or coalesce(nullif(x->>'jumlah','')::bigint,0)<=0)
  then raise exception 'Baris operasional berbeda siklus atau tidak valid'; end if;

  if jsonb_array_length(p_absensi)>0 then
    insert into public.absensi
    select * from jsonb_populate_recordset(null::public.absensi,p_absensi);
  end if;
  if jsonb_array_length(p_pengeluaran)>0 then
    perform public.simpan_pengeluaran_akun(p_pengeluaran);
  end if;
  if jsonb_array_length(p_utang)>0 then
    insert into public.utang
      (id,siklus_id,tanggal,pihak,jenis,barang_jasa,jumlah,keterangan,referensi_tabel,referensi_id,created_by)
    select gen_random_uuid(),siklus_id,tanggal,pihak,jenis,barang_jasa,jumlah,keterangan,
      referensi_tabel,referensi_id,created_by
    from jsonb_to_recordset(p_utang) as u(
      siklus_id uuid,tanggal date,pihak text,jenis text,barang_jasa text,
      jumlah bigint,keterangan text,referensi_tabel text,referensi_id uuid,created_by uuid
    );
  end if;
end;
$$;

notify pgrst, 'reload schema';
