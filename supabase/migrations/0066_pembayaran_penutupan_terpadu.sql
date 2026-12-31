-- Bayar hak modal/laba siklus yang sudah ditutup secara atomik dan multi-akun.
create or replace function public.bayar_penutupan_terpadu(
  p_porsi uuid,
  p_tanggal date,
  p_bagian jsonb,
  p_pengguna uuid default null
) returns void
language plpgsql
set search_path = public
as $$
declare
  pp public.penutupan_porsi%rowtype;
  v_siklus uuid;
  v_ditutup timestamptz;
  v_sisa_modal bigint;
  v_sisa_laba bigint;
  v_modal bigint;
  v_laba bigint;
  v_tersedia bigint;
  v_saldo_cadangan bigint;
  v_akun uuid;
  b jsonb;
  r record;
  v_id uuid;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if p_tanggal is null or jsonb_typeof(p_bagian)<>'array' or jsonb_array_length(p_bagian)=0 then
    raise exception 'Rincian pembayaran tidak valid';
  end if;
  select * into pp from public.penutupan_porsi where id=p_porsi for update;
  if not found then raise exception 'Hak penutupan tidak ditemukan'; end if;
  select p.siklus_id,s.ditutup_at into v_siklus,v_ditutup
    from public.penutupan p join public.siklus s on s.id=p.siklus_id
    where p.id=pp.penutupan_id for update of p,s;
  if not found then raise exception 'Data penutupan tidak ditemukan'; end if;
  v_sisa_modal := pp.hak_modal-pp.modal_kembali-pp.modal_terbayar;
  v_sisa_laba := pp.hak_laba-pp.bagian_laba-pp.laba_terbayar;
  select coalesce(sum((x->>'jumlah')::bigint) filter(where x->>'jenis'='modal'),0),
         coalesce(sum((x->>'jumlah')::bigint) filter(where x->>'jenis'='laba'),0)
    into v_modal,v_laba from jsonb_array_elements(p_bagian) x;
  if v_modal<0 or v_laba<0 or v_modal+v_laba=0 or v_modal>v_sisa_modal or v_laba>v_sisa_laba then
    raise exception 'Nominal melebihi sisa hak modal atau laba';
  end if;

  for r in
    select akun_id from (
      select distinct nullif(x->>'akun_id','')::uuid akun_id from jsonb_array_elements(p_bagian) x
      union select null::uuid
    ) q where akun_id is not null order by akun_id
  loop
    perform 1 from public.akun_dana where id=r.akun_id and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun pembayaran tidak aktif'; end if;
  end loop;

  for r in
    select (x->>'akun_id')::uuid akun_id,x->>'sumber' sumber,
      sum((x->>'jumlah')::bigint) jumlah
    from jsonb_array_elements(p_bagian) x group by (x->>'akun_id')::uuid,x->>'sumber'
  loop
    if r.akun_id is null or r.jumlah<=0 or r.sumber not in ('kas','cadangan') then
      raise exception 'Bagian pembayaran tidak valid';
    end if;
    if r.sumber='kas' then
      select coalesce(tersedia,0) into v_tersedia from public.saldo_dana_siklus
        where akun_id=r.akun_id and siklus_id=v_siklus;
      if coalesce(v_tersedia,0)<r.jumlah then raise exception 'Saldo siklus tidak cukup'; end if;
    else
      if v_ditutup is null then
        perform public.periksa_pemakaian_cadangan(v_siklus,r.akun_id,r.jumlah::bigint);
      else
        select coalesce(cadangan,0) into v_tersedia from public.saldo_dana_siklus
          where akun_id=r.akun_id and siklus_id=v_siklus;
        if coalesce(v_tersedia,0)<r.jumlah then raise exception 'Saldo cadangan tidak cukup'; end if;
      end if;
    end if;
  end loop;

  for b in select value from jsonb_array_elements(p_bagian) loop
    v_akun := nullif(b->>'akun_id','')::uuid;
    if b->>'jenis' not in ('modal','laba') or coalesce((b->>'jumlah')::bigint,0)<=0 then
      raise exception 'Rincian jenis/nominal pembayaran tidak valid';
    end if;
    if b->>'sumber'='kas' and not (
      ((b->>'metode'='tunai') and exists(select 1 from public.akun_dana where id=v_akun and jenis='kas')) or
      ((b->>'metode'='transfer') and exists(select 1 from public.akun_dana where id=v_akun and jenis<>'kas'))
    ) then raise exception 'Akun tidak sesuai metode pembayaran'; end if;
    if b->>'sumber'='cadangan' and coalesce(b->>'metode','') not in ('','cadangan') then
      raise exception 'Pembayaran cadangan tidak memakai metode kas/transfer';
    end if;
    v_id := gen_random_uuid();
    if b->>'sumber'='cadangan' then
      if v_ditutup is null then
        perform public.catat_bayar_cadangan(v_siklus,v_akun,(b->>'jumlah')::bigint,p_tanggal,
          'penutupan_'||(b->>'jenis'),p_porsi,
          'Pembayaran penutupan '||(b->>'jenis')||' untuk '||pp.investor_nama,p_pengguna);
      else
        select coalesce(sum(case when jenis='masuk' then jumlah else -jumlah end),0)-(b->>'jumlah')::bigint
          into v_saldo_cadangan from public.cadangan_mutasi where siklus_id=v_siklus and akun_id=v_akun;
        insert into public.cadangan_mutasi(id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah,akun_id,keterangan,created_by)
          values(gen_random_uuid(),v_siklus,p_tanggal,'keluar',(b->>'jumlah')::bigint,v_saldo_cadangan,
            v_akun,'Pembayaran penutupan '||(b->>'jenis')||' untuk '||pp.investor_nama,p_pengguna);
        insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
          values(gen_random_uuid(),v_siklus,p_tanggal,'penutupan_'||(b->>'jenis'),p_porsi,
            (b->>'jumlah')::bigint,'cadangan',v_akun,'Pembayaran penutupan '||(b->>'jenis')||' untuk '||pp.investor_nama,p_pengguna);
      end if;
    elsif b->>'sumber'='kas' then
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
        values(v_id,v_siklus,p_tanggal,'penutupan_'||(b->>'jenis'),p_porsi,
          (b->>'jumlah')::bigint,b->>'metode',v_akun,
          'Pembayaran penutupan '||(b->>'jenis')||' untuk '||pp.investor_nama,p_pengguna);
    else raise exception 'Sumber dana tidak valid'; end if;
  end loop;
  update public.penutupan_porsi set modal_terbayar=modal_terbayar+v_modal,
    laba_terbayar=laba_terbayar+v_laba where id=p_porsi;
end;
$$;
notify pgrst, 'reload schema';
