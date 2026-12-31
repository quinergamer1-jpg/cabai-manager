-- Pengaturan nominal per siklus. NULL menggunakan persentase seperti sebelum modal kembali.
alter table public.siklus add column if not exists cadangan_setelah_modal bigint default 1000000
  check (cadangan_setelah_modal is null or cadangan_setelah_modal >= 0);

-- Angka pembagian berasal dari packages/core. Simpan seluruh rekap atau batalkan semuanya.
create or replace function public.simpan_rekap_periode_terpadu(
  p_siklus uuid, p_periode jsonb, p_bagian jsonb, p_petik jsonb, p_biaya jsonb,
  p_modal_aktual bigint, p_hak_sebelum bigint, p_saldo_cadangan bigint, p_akun uuid
) returns uuid language plpgsql set search_path = public as $$
declare
  v_id uuid := gen_random_uuid();
  v_nomor integer; v_modal bigint; v_hak bigint; v_saldo bigint;
  v_petik jsonb; v_biaya jsonb; b jsonb;
begin
  perform 1 from public.siklus where id=p_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  perform 1 from public.investor where siklus_id=p_siklus and deleted_at is null for update;
  select aset_nilai + coalesce((select sum(s.jumlah) from public.setoran s
    join public.investor i on i.id=s.investor_id where i.siklus_id=p_siklus and i.deleted_at is null),0)
    into v_modal from public.siklus where id=p_siklus;
  select coalesce(sum(pengembalian_modal),0), coalesce(max(nomor),0)+1
    into v_hak,v_nomor from public.periode where siklus_id=p_siklus;
  select coalesce(sum(case when jenis='masuk' then jumlah else -jumlah end),0)
    into v_saldo from public.cadangan_mutasi where siklus_id=p_siklus;
  if v_modal <> p_modal_aktual or v_hak <> p_hak_sebelum or v_saldo <> p_saldo_cadangan
    or v_nomor <> (p_periode->>'nomor')::integer then
    raise exception 'Modal, cadangan atau periode berubah. Muat ulang sebelum menyimpan';
  end if;
  if v_hak > v_modal then raise exception 'Hak modal lama melebihi modal aktual. Rekonsiliasi dahulu'; end if;
  -- Kunci baris sumber yang akan ditautkan dan cocokkan nilai terakhirnya.
  perform 1 from public.petikan where siklus_id=p_siklus and periode_id is null for update;
  perform 1 from public.pengeluaran where siklus_id=p_siklus and periode_id is null
    and status_anggaran in ('dalam_pagu','disetujui') for update;
  select coalesce(jsonb_object_agg(id::text,omzet),'{}'::jsonb) into v_petik
    from public.petikan where siklus_id=p_siklus and periode_id is null;
  select coalesce(jsonb_object_agg(id::text,total),'{}'::jsonb) into v_biaya
    from public.pengeluaran where siklus_id=p_siklus and periode_id is null
      and status_anggaran in ('dalam_pagu','disetujui');
  if v_petik <> p_petik or v_biaya <> p_biaya then
    raise exception 'Petikan atau biaya berubah. Muat ulang sebelum menyimpan';
  end if;
  if (select coalesce(sum(value::bigint),0) from jsonb_each_text(v_petik)) <> (p_periode->>'omzet')::bigint
    or (select coalesce(sum(value::bigint),0) from jsonb_each_text(v_biaya)) <> (p_periode->>'biaya')::bigint
    or (select coalesce(sum((value->>'pembayaran')::bigint),0) from jsonb_array_elements(p_bagian)) <> (p_periode->>'pengembalian_modal')::bigint
    or (select coalesce(sum((value->>'bagian_laba')::bigint),0) from jsonb_array_elements(p_bagian)) <> (p_periode->>'laba_periode')::bigint then
    raise exception 'Jumlah rincian tidak cocok dengan rekap';
  end if;
  insert into public.periode(id,siklus_id,nomor,tanggal,kas_tersedia,omzet,biaya,cadangan_masuk,
    pengeluaran_cadangan,pengembalian_modal,laba_periode,sisa_modal,status,alasan_tunda,bukti_tunda_ref)
  values(v_id,p_siklus,v_nomor,(p_periode->>'tanggal')::date,(p_periode->>'kas_tersedia')::bigint,
    (p_periode->>'omzet')::bigint,(p_periode->>'biaya')::bigint,(p_periode->>'cadangan_masuk')::bigint,
    0,(p_periode->>'pengembalian_modal')::bigint,(p_periode->>'laba_periode')::bigint,
    (p_periode->>'sisa_modal')::bigint,'draft',p_periode->>'alasan_tunda',p_periode->>'bukti_tunda_ref');
  if (p_periode->>'cadangan_masuk')::bigint > 0 then
    if p_akun is null then raise exception 'Pilih akun cadangan'; end if;
    perform 1 from public.akun_dana where id=p_akun and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun cadangan tidak tersedia'; end if;
    if coalesce((select tersedia from public.saldo_dana_siklus
      where akun_id=p_akun and siklus_id=p_siklus),0) < (p_periode->>'cadangan_masuk')::bigint then
      raise exception 'Saldo siklus pada akun cadangan tidak cukup';
    end if;
    insert into public.cadangan_mutasi(id,siklus_id,periode_id,tanggal,jenis,jumlah,akun_id,saldo_sesudah,keterangan)
    values(gen_random_uuid(),p_siklus,v_id,(p_periode->>'tanggal')::date,'masuk',
      (p_periode->>'cadangan_masuk')::bigint,p_akun,v_saldo+(p_periode->>'cadangan_masuk')::bigint,
      'Masuk dari rekap periode');
  end if;
  update public.petikan set periode_id=v_id where siklus_id=p_siklus and periode_id is null;
  update public.pengeluaran set periode_id=v_id where siklus_id=p_siklus and periode_id is null
    and status_anggaran in ('dalam_pagu','disetujui');
  for b in select value from jsonb_array_elements(p_bagian) loop
    insert into public.periode_bagian(periode_id,pihak,investor_id,pembayaran,bagian_laba)
    values(v_id,b->>'pihak',(b->>'investor_id')::uuid,(b->>'pembayaran')::bigint,(b->>'bagian_laba')::bigint);
  end loop;
  return v_id;
end;
$$;

-- Pembayaran talangan nyata, termasuk beberapa akun, disimpan dalam satu transaksi.
create or replace function public.bayar_talangan_terpadu(
  p_talangan uuid, p_tanggal date, p_bagian jsonb, p_pengguna uuid
) returns void language plpgsql set search_path = public as $$
declare t record; b jsonb; v_jumlah bigint; v_bayar bigint := 0; v_lama bigint; v_akun uuid; v_tersedia bigint;
begin
  select * into t from public.talangan where id=p_talangan for update;
  if not found or t.status <> 'belum_lunas' then raise exception 'Talangan tidak tersedia'; end if;
  select coalesce(sum(jumlah),0) into v_lama from public.kas_keluar
    where tujuan='talangan' and referensi_id=p_talangan and deleted_at is null;
  if jsonb_array_length(p_bagian)=0 then raise exception 'Pembayaran kosong'; end if;
  for b in select value from jsonb_array_elements(p_bagian) loop
    v_jumlah := (b->>'jumlah')::bigint; v_akun := (b->>'akun_id')::uuid;
    if coalesce(v_jumlah,0)<=0 or v_akun is null then raise exception 'Jumlah dan akun wajib diisi'; end if;
    perform 1 from public.akun_dana where id=v_akun and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun tidak tersedia'; end if;
    if b->>'sumber'<>'cadangan' and not ((b->>'metode'='tunai' and (select jenis='kas' from public.akun_dana where id=v_akun))
      or (b->>'metode'='transfer' and (select jenis<>'kas' from public.akun_dana where id=v_akun))) then
      raise exception 'Akun tidak sesuai metode pembayaran';
    end if;
    select case when b->>'sumber'='cadangan' then cadangan else tersedia end into v_tersedia
      from public.saldo_dana_siklus where akun_id=v_akun and siklus_id=t.siklus_id;
    if coalesce(v_tersedia,0)<v_jumlah then raise exception 'Saldo siklus pada akun tidak cukup'; end if;
    v_bayar := v_bayar + v_jumlah;
    if v_lama+v_bayar > t.jumlah then raise exception 'Pembayaran melebihi sisa talangan'; end if;
    if b->>'sumber'='cadangan' then
      perform public.catat_bayar_cadangan(t.siklus_id,v_akun,v_jumlah,p_tanggal,'talangan',p_talangan,'Pelunasan talangan',p_pengguna);
    else
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
      values(gen_random_uuid(),t.siklus_id,p_tanggal,'talangan',p_talangan,v_jumlah,b->>'metode',v_akun,'Pelunasan talangan',p_pengguna);
    end if;
  end loop;
  if v_lama+v_bayar=t.jumlah then
    update public.talangan set status='lunas',tanggal_lunas=p_tanggal where id=p_talangan;
  end if;
end;
$$;
notify pgrst, 'reload schema';
