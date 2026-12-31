-- Pelunasan utang, biaya admin, dan perubahan status menjadi satu transaksi DB.
create or replace function public.catat_pelunasan_utang_terpadu(
  p_utang uuid,
  p_tanggal date,
  p_bagian jsonb,
  p_admin bigint default 0,
  p_admin_akun uuid default null,
  p_pengguna uuid default null
) returns void
language plpgsql
set search_path = public
as $$
declare
  u public.utang%rowtype;
  b jsonb;
  v_sisa bigint;
  v_total bigint := 0;
  v_admin_akun uuid;
  v_id uuid;
  v_akun uuid;
  v_sumber text;
  v_tersedia bigint;
  r record;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if p_tanggal is null or coalesce(p_admin,0) < 0 or jsonb_typeof(p_bagian) <> 'array'
      or jsonb_array_length(p_bagian) = 0 then
    raise exception 'Rincian pembayaran tidak valid';
  end if;
  select * into u from public.utang where id=p_utang and deleted_at is null for update;
  if not found then raise exception 'Utang tidak ditemukan atau sudah dihapus'; end if;

  select coalesce(sum(jumlah),0) into v_total from jsonb_to_recordset(p_bagian) as x(jumlah bigint);
  v_sisa := u.jumlah - coalesce((select sum(up.jumlah) from public.utang_pelunasan up
    where up.utang_id=u.id and up.deleted_at is null),0);
  if v_total <= 0 or v_total > v_sisa then raise exception 'Nominal melebihi sisa utang'; end if;

  -- Kunci semua akun dalam urutan konsisten untuk mencegah saldo balapan.
  for r in
    select akun_id from (
      select distinct nullif(x->>'akun_id','')::uuid akun_id from jsonb_array_elements(p_bagian) x
      union select case when p_admin>0 then p_admin_akun else null end
    ) q where akun_id is not null order by akun_id
  loop
    perform 1 from public.akun_dana where id=r.akun_id and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun pembayaran tidak aktif'; end if;
  end loop;
  if p_admin > 0 then
    if p_admin_akun is null then raise exception 'Akun biaya admin wajib dipilih'; end if;
  end if;

  for r in
    select (x->>'akun_id')::uuid akun_id, x->>'sumber' sumber,
      sum((x->>'jumlah')::bigint) jumlah
    from jsonb_array_elements(p_bagian) x
    group by (x->>'akun_id')::uuid, x->>'sumber'
  loop
    if r.akun_id is null or r.jumlah <= 0 or r.sumber not in ('kas','cadangan') then
      raise exception 'Bagian pembayaran tidak valid';
    end if;
    if r.sumber='kas' then
      if u.siklus_id is not null then
        select coalesce(tersedia,0) into v_tersedia from public.saldo_dana_siklus
          where akun_id=r.akun_id and siklus_id=u.siklus_id;
      else
        select coalesce(saldo_fisik,0) into v_tersedia from public.saldo_akun_siklus
          where akun_id=r.akun_id;
      end if;
      if coalesce(v_tersedia,0) < r.jumlah then
        raise exception 'Saldo siklus tidak cukup pada akun pembayaran';
      end if;
    else
      if u.siklus_id is null then raise exception 'Utang tanpa siklus tidak dapat dibayar dari cadangan'; end if;
      perform public.periksa_pemakaian_cadangan(u.siklus_id,r.akun_id,r.jumlah::bigint);
    end if;
  end loop;
  if p_admin > 0 then
    if u.siklus_id is not null then
      select coalesce(tersedia,0) into v_tersedia from public.saldo_dana_siklus
        where akun_id=p_admin_akun and siklus_id=u.siklus_id;
    else
      select coalesce(saldo_fisik,0) into v_tersedia from public.saldo_akun_siklus where akun_id=p_admin_akun;
    end if;
    if coalesce(v_tersedia,0) < p_admin then raise exception 'Saldo akun untuk biaya admin tidak cukup'; end if;
  end if;

  for b in select value from jsonb_array_elements(p_bagian) loop
    v_akun := nullif(b->>'akun_id','')::uuid;
    v_sumber := b->>'sumber';
    if coalesce((b->>'jumlah')::bigint,0) <= 0 then raise exception 'Nominal pembayaran harus lebih dari nol'; end if;
    if v_sumber='kas' and not (
      ((b->>'metode'='tunai') and exists(select 1 from public.akun_dana where id=v_akun and jenis='kas')) or
      ((b->>'metode'='transfer') and exists(select 1 from public.akun_dana where id=v_akun and jenis<>'kas'))
    ) then raise exception 'Akun tidak sesuai metode pembayaran'; end if;
    if v_sumber='cadangan' then
      if b->>'metode' is not null then raise exception 'Pembayaran cadangan tidak memakai metode kas/transfer'; end if;
      perform public.periksa_pemakaian_cadangan(u.siklus_id,v_akun,(b->>'jumlah')::bigint);
    elsif v_sumber<>'kas' then raise exception 'Sumber dana tidak valid'; end if;

    v_id := gen_random_uuid();
    insert into public.utang_pelunasan(id,utang_id,siklus_id,tanggal,jumlah,metode,akun_id,keterangan,created_by)
      values(v_id,u.id,u.siklus_id,p_tanggal,(b->>'jumlah')::bigint,
        case when v_sumber='cadangan' then null else b->>'metode' end,
        case when v_sumber='cadangan' then null else v_akun end,
        case when v_sumber='cadangan' then 'Pelunasan utang dari cadangan' else 'Pelunasan utang' end,p_pengguna);
    if v_sumber='cadangan' then
      perform public.catat_bayar_cadangan(u.siklus_id,v_akun,(b->>'jumlah')::bigint,p_tanggal,
        'pelunasan_utang',v_id,'Pelunasan utang '||u.pihak,p_pengguna);
      if u.jenis<>'pembelian' then
        insert into public.pengeluaran(id,siklus_id,tanggal,kategori,barang_jasa,total,sumber_dana,akun_id,status_anggaran,created_by)
          values(gen_random_uuid(),u.siklus_id,p_tanggal,'lain','Pelunasan utang '||u.pihak,
            (b->>'jumlah')::bigint,'cadangan',v_akun,'dalam_pagu',p_pengguna);
      end if;
    elsif u.jenis='pembelian' or u.siklus_id is null then
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
        values(gen_random_uuid(),u.siklus_id,p_tanggal,'utang',v_id,(b->>'jumlah')::bigint,
          b->>'metode',v_akun,'Pelunasan utang '||u.pihak,p_pengguna);
    else
      insert into public.pengeluaran(id,siklus_id,tanggal,kategori,barang_jasa,total,sumber_dana,akun_id,metode,status_anggaran,created_by)
        values(gen_random_uuid(),u.siklus_id,p_tanggal,'lain','Pelunasan utang '||u.pihak,
          (b->>'jumlah')::bigint,'kas',v_akun,b->>'metode','dalam_pagu',p_pengguna);
    end if;
  end loop;

  if p_admin > 0 then
    if u.siklus_id is null then
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,akun_id,keterangan,created_by)
        values(gen_random_uuid(),null,p_tanggal,'biaya_admin_utang',u.id,p_admin,p_admin_akun,
          'Biaya admin pelunasan utang '||u.pihak,p_pengguna);
    else
      insert into public.pengeluaran(id,siklus_id,tanggal,kategori,barang_jasa,total,sumber_dana,akun_id,metode,status_anggaran,created_by)
        values(gen_random_uuid(),u.siklus_id,p_tanggal,'lain','Biaya admin pelunasan utang '||u.pihak,
          p_admin,'kas',p_admin_akun,
          case when (select jenis='kas' from public.akun_dana where id=p_admin_akun) then 'tunai' else 'transfer' end,
          'dalam_pagu',p_pengguna);
    end if;
  end if;

  if v_total = v_sisa then
    update public.utang set status='lunas',tanggal_lunas=p_tanggal where id=u.id;
  end if;
end;
$$;
notify pgrst, 'reload schema';
