-- Simpan aktivitas, absensi, pengeluaran berbayar, dan hutang biaya aktivitas atomik.
create or replace function public.simpan_aktivitas_lapangan_terpadu(
  p_aplikasi jsonb,
  p_absensi jsonb,
  p_pengeluaran jsonb,
  p_utang jsonb
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_siklus uuid;
  r record;
  v_stok numeric;
begin
  if not public.is_pengelola() then
    raise exception 'Akses pengelola diperlukan';
  end if;
  if jsonb_typeof(p_aplikasi) <> 'array' or jsonb_array_length(p_aplikasi) = 0
     or jsonb_typeof(p_absensi) <> 'array'
     or jsonb_typeof(p_pengeluaran) <> 'array'
     or jsonb_typeof(p_utang) <> 'array' then
    raise exception 'Rincian aktivitas tidak valid';
  end if;

  v_siklus := nullif(p_aplikasi->0->>'siklus_id', '')::uuid;
  if v_siklus is null then raise exception 'Siklus aktivitas wajib diisi'; end if;
  perform 1 from public.siklus
    where id = v_siklus and ditutup_at is null
    for update;
  if not found then raise exception 'Siklus tidak tersedia atau sudah ditutup'; end if;

  if exists(
    select 1 from jsonb_array_elements(p_aplikasi) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(x->>'tanggal','')::date is null
       or coalesce(nullif(x->>'jumlah_habis','')::numeric,0) < 0
  ) then raise exception 'Baris aplikasi berbeda siklus atau tidak valid'; end if;
  if exists(
    select 1 from jsonb_array_elements(p_absensi) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(x->>'tanggal','')::date is null
       or coalesce(nullif(x->>'upah','')::bigint,-1) < 0
  ) then raise exception 'Baris upah berbeda siklus atau tidak valid'; end if;
  if exists(
    select 1 from jsonb_array_elements(p_pengeluaran) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or coalesce(nullif(x->>'total','')::bigint,0) <= 0
       or nullif(x->>'akun_id','')::uuid is null
  ) then raise exception 'Akun, nominal, atau siklus biaya aktivitas tidak valid'; end if;
  if exists(
    select 1 from jsonb_array_elements(p_utang) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(trim(x->>'pihak'),'') is null
       or coalesce(nullif(x->>'jumlah','')::bigint,0) <= 0
       or not exists(
         select 1 from jsonb_array_elements(p_aplikasi) a
         where nullif(a->>'id','')::uuid = nullif(x->>'referensi_id','')::uuid
       )
  ) then raise exception 'Kreditur atau rincian hutang aktivitas tidak valid'; end if;

  -- Serialkan pemakaian per produk, lalu cek saldo stok terbaru di database.
  for r in
    select produk_id, sum(jumlah_habis)::numeric jumlah_habis
    from jsonb_to_recordset(p_aplikasi) as a(produk_id uuid,jumlah_habis numeric)
    where produk_id is not null
    group by produk_id order by produk_id
  loop
    perform 1 from public.produk where id=r.produk_id for update;
    if not found then raise exception 'Produk aktivitas tidak ditemukan'; end if;
    select
      coalesce((select sum(b.jumlah) from public.pembelian b
        where b.siklus_id=v_siklus and b.produk_id=r.produk_id),0)
      - coalesce((select sum(a.jumlah_habis) from public.aplikasi a
        where a.siklus_id=v_siklus and a.produk_id=r.produk_id),0)
      into v_stok;
    if v_stok < r.jumlah_habis then
      raise exception 'Stok produk % tidak cukup. Tersedia %, dibutuhkan %', r.produk_id, v_stok, r.jumlah_habis;
    end if;
  end loop;

  insert into public.aplikasi
  select * from jsonb_populate_recordset(null::public.aplikasi, p_aplikasi);
  if jsonb_array_length(p_absensi) > 0 then
    insert into public.absensi
    select * from jsonb_populate_recordset(null::public.absensi, p_absensi);
  end if;
  if jsonb_array_length(p_pengeluaran) > 0 then
    perform public.simpan_pengeluaran_akun(p_pengeluaran);
  end if;
  if jsonb_array_length(p_utang) > 0 then
    insert into public.utang
      (id,siklus_id,tanggal,pihak,jenis,barang_jasa,jumlah,keterangan,referensi_tabel,referensi_id,created_by)
    select gen_random_uuid(),siklus_id,tanggal,pihak,jenis,barang_jasa,jumlah,keterangan,referensi_tabel,referensi_id,created_by
    from jsonb_to_recordset(p_utang) as u(
      siklus_id uuid,tanggal date,pihak text,jenis text,barang_jasa text,
      jumlah bigint,keterangan text,referensi_tabel text,referensi_id uuid,created_by uuid
    );
  end if;
end;
$$;

-- Absensi mingguan dan pembayaran langsung tetap satu transaksi.
create or replace function public.simpan_absensi_mingguan_terpadu(
  p_absensi jsonb,
  p_pengeluaran jsonb
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_siklus uuid;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_absensi)<>'array' or jsonb_array_length(p_absensi)=0
     or jsonb_typeof(p_pengeluaran)<>'array' then
    raise exception 'Rincian absensi tidak valid';
  end if;
  v_siklus := nullif(p_absensi->0->>'siklus_id','')::uuid;
  if v_siklus is null then raise exception 'Siklus absensi wajib diisi'; end if;
  perform 1 from public.siklus where id=v_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak tersedia atau sudah ditutup'; end if;
  if exists(select 1 from jsonb_array_elements(p_absensi) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(x->>'tanggal','')::date is null
       or coalesce(nullif(x->>'upah','')::bigint,-1)<0)
  then raise exception 'Baris absensi tidak valid'; end if;
  if exists(select 1 from jsonb_array_elements(p_pengeluaran) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or coalesce(nullif(x->>'total','')::bigint,0)<=0
       or nullif(x->>'akun_id','')::uuid is null)
  then raise exception 'Akun, nominal, atau siklus upah tidak valid'; end if;
  insert into public.absensi
  select * from jsonb_populate_recordset(null::public.absensi,p_absensi);
  if jsonb_array_length(p_pengeluaran)>0 then
    perform public.simpan_pengeluaran_akun(p_pengeluaran);
  end if;
end;
$$;

-- Slip, pembaruan terbayar absensi, biaya upah, dan pemakaian cadangan atomik.
create or replace function public.bayar_upah_terpadu(
  p_slip jsonb,
  p_pembayaran jsonb,
  p_pengeluaran jsonb
) returns table(id uuid, token_akses uuid)
language plpgsql
set search_path = public
as $$
declare
  v_slip uuid;
  v_token uuid;
  v_total bigint := 0;
  v_pengeluaran bigint := 0;
  v_siklus uuid;
  v_pekerja uuid;
  r record;
  a public.absensi%rowtype;
  v_bayar bigint;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_slip)<>'object' or jsonb_typeof(p_pembayaran)<>'array'
     or jsonb_array_length(p_pembayaran)=0 or jsonb_typeof(p_pengeluaran)<>'array' then
    raise exception 'Rincian pembayaran upah tidak valid';
  end if;
  if p_slip->>'metode_bayar' not in ('tunai','transfer')
     or p_slip->>'sumber_dana' not in ('kas','cadangan') then
    raise exception 'Metode atau sumber dana upah tidak valid';
  end if;
  if exists(
    select 1 from jsonb_array_elements(p_pembayaran) x
    group by x->>'absensi_id' having count(*)>1
  ) then raise exception 'Catatan absensi ganda dalam satu slip'; end if;
  for r in
    select (x->>'absensi_id')::uuid absensi_id,(x->>'dibayar')::bigint dibayar
    from jsonb_array_elements(p_pembayaran) x order by (x->>'absensi_id')::uuid
  loop
    select * into a from public.absensi where absensi.id=r.absensi_id for update;
    if not found then raise exception 'Catatan absensi tidak ditemukan'; end if;
    if a.siklus_id is null then raise exception 'Upah harus tertaut ke siklus'; end if;
    if v_siklus is null then
      v_siklus := a.siklus_id;
      v_pekerja := a.pekerja_id;
    elsif a.siklus_id<>v_siklus or a.pekerja_id<>v_pekerja then
      raise exception 'Satu slip hanya boleh memuat satu pekerja dan satu siklus';
    end if;
    if coalesce(r.dibayar,0)<=0 or coalesce(a.terbayar,0)+r.dibayar>a.upah then
      raise exception 'Nominal pembayaran melebihi sisa upah';
    end if;
    v_total := v_total+r.dibayar;
  end loop;
  if v_total<=0 or v_total<>(p_slip->>'total_upah')::bigint then
    raise exception 'Total slip tidak sama dengan rincian pembayaran';
  end if;
  if (p_slip->>'siklus_id')::uuid is distinct from v_siklus
     or (p_slip->>'pekerja_id')::uuid is distinct from v_pekerja then
    raise exception 'Pekerja atau siklus slip tidak cocok dengan absensi';
  end if;
  if exists(select 1 from jsonb_array_elements(p_pengeluaran) x
    where (x->>'siklus_id')::uuid is distinct from v_siklus
       or (x->>'sumber_dana') not in ('kas','cadangan')) then
    raise exception 'Pengeluaran slip harus memakai sumber dana dan siklus yang sama';
  end if;
  select coalesce(sum((x->>'total')::bigint),0) into v_pengeluaran
    from jsonb_array_elements(p_pengeluaran) x;
  if v_pengeluaran<>v_total then
    raise exception 'Total pengeluaran upah tidak sama dengan nominal slip';
  end if;

  insert into public.slip_pembayaran(
    pekerja_id,nama_pekerja,siklus_id,total_upah,jumlah_catatan,rincian,
    metode_bayar,sumber_dana,created_by
  ) values(
    (p_slip->>'pekerja_id')::uuid,p_slip->>'nama_pekerja',
    nullif(p_slip->>'siklus_id','')::uuid,v_total,
    (p_slip->>'jumlah_catatan')::integer,coalesce(p_slip->'rincian','[]'::jsonb),
    p_slip->>'metode_bayar',p_slip->>'sumber_dana',nullif(p_slip->>'created_by','')::uuid
  ) returning slip_pembayaran.id,slip_pembayaran.token_akses into v_slip,v_token;

  for r in
    select (x->>'absensi_id')::uuid absensi_id,(x->>'dibayar')::bigint dibayar
    from jsonb_array_elements(p_pembayaran) x
  loop
    update public.absensi set
      terbayar=coalesce(terbayar,0)+r.dibayar,
      status_bayar=case when coalesce(terbayar,0)+r.dibayar>=upah then 'lunas' else 'belum' end,
      slip_pembayaran_id=v_slip,
      dibayar_at=case when coalesce(terbayar,0)+r.dibayar>=upah then now() else null end
    where absensi.id=r.absensi_id;
  end loop;
  if jsonb_array_length(p_pengeluaran)>0 then
    perform public.simpan_pengeluaran_akun(p_pengeluaran);
  end if;
  return query select v_slip,v_token;
end;
$$;

notify pgrst, 'reload schema';
