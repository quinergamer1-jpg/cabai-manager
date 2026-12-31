-- Pembayaran hak investor dapat dibagi ke beberapa akun dalam satu transaksi.
create or replace function public.bayar_investor_terpadu(
  p_siklus uuid, p_investor uuid, p_jenis text, p_tanggal date, p_bagian jsonb, p_pengguna uuid
) returns uuid language plpgsql set search_path = public as $$
declare b jsonb; v_id uuid; v_keluar uuid; v_akun uuid; v_jumlah bigint; v_total bigint := 0;
  v_hak bigint; v_bayar bigint; v_tersedia bigint; v_pertama uuid;
begin
  perform 1 from public.siklus where id=p_siklus for update;
  perform 1 from public.investor where id=p_investor and siklus_id=p_siklus and deleted_at is null for update;
  if not found or p_jenis not in ('modal','laba') then raise exception 'Investor atau jenis tidak valid'; end if;
  select coalesce(sum(case when p_jenis='modal' then b.pembayaran else b.bagian_laba end),0)
    into v_hak from public.periode_bagian b join public.periode p on p.id=b.periode_id
    where p.siklus_id=p_siklus and b.investor_id=p_investor;
  select coalesce(sum(jumlah),0) into v_bayar from public.pembayaran_investor
    where siklus_id=p_siklus and investor_id=p_investor and jenis=p_jenis and deleted_at is null;
  if jsonb_array_length(p_bagian)=0 then raise exception 'Bagian pembayaran kosong'; end if;
  for b in select value from jsonb_array_elements(p_bagian) loop
    v_jumlah := (b->>'jumlah')::bigint; v_akun := (b->>'akun_id')::uuid;
    if coalesce(v_jumlah,0)<=0 or v_akun is null or b->>'sumber' not in ('kas','cadangan') then
      raise exception 'Bagian pembayaran tidak valid';
    end if;
    perform 1 from public.akun_dana where id=v_akun and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun tidak tersedia'; end if;
    if b->>'sumber'='kas' and not ((b->>'metode'='tunai' and (select jenis='kas' from public.akun_dana where id=v_akun))
      or (b->>'metode'='transfer' and (select jenis<>'kas' from public.akun_dana where id=v_akun))) then
      raise exception 'Akun tidak sesuai metode pembayaran';
    end if;
    v_total := v_total+v_jumlah;
    if v_total+v_bayar>v_hak then raise exception 'Pembayaran melebihi hak yang belum dibayar'; end if;
    select case when b->>'sumber'='cadangan' then cadangan else tersedia end into v_tersedia
      from public.saldo_dana_siklus where akun_id=v_akun and siklus_id=p_siklus;
    if coalesce(v_tersedia,0)<v_jumlah then raise exception 'Saldo siklus tidak cukup'; end if;
    v_id := gen_random_uuid();
    if v_pertama is null then v_pertama := v_id; end if;
    insert into public.pembayaran_investor(id,siklus_id,investor_id,jenis,jumlah,sumber,metode,akun_id,tanggal,created_by)
      values(v_id,p_siklus,p_investor,p_jenis,v_jumlah,b->>'sumber',b->>'metode',v_akun,p_tanggal,p_pengguna);
    if b->>'sumber'='cadangan' then
      v_keluar := public.catat_bayar_cadangan(p_siklus,v_akun,v_jumlah,p_tanggal,
        'investor_'||p_jenis,v_id,'Pembayaran investor',p_pengguna);
    else
      v_keluar := gen_random_uuid();
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
        values(v_keluar,p_siklus,p_tanggal,'investor_'||p_jenis,v_id,v_jumlah,b->>'metode',v_akun,'Pembayaran investor',p_pengguna);
    end if;
    update public.pembayaran_investor set kas_keluar_id=v_keluar where id=v_id;
  end loop;
  return v_pertama;
end;
$$;
notify pgrst, 'reload schema';
