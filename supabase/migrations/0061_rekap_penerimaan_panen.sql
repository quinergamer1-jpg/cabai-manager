-- Rekap kas panen mengikuti uang yang benar-benar diterima, termasuk cicilan piutang.
alter table public.kas_masuk add column if not exists periode_id uuid references public.periode(id);
-- Catatan lama yang petikannya sudah direkap dianggap telah masuk rekap lama.
-- Cocokkan rekap lama yang mencakup piutang sebelum memakai hasilnya.
create or replace view public.penerimaan_panen_tersedia with (security_invoker=true) as
select k.id,k.siklus_id,k.periode_id,k.jumlah,k.jumlah as omzet,k.tanggal
from public.kas_masuk k
left join public.penjualan_piutang_pelunasan l on k.sumber='piutang' and l.id=k.referensi_id
left join public.penjualan_piutang q on q.id=l.piutang_id
join public.petikan p on p.id=case when k.sumber='penjualan_tunai' then k.referensi_id else q.petikan_id end
where k.sumber in ('penjualan_tunai','piutang') and k.deleted_at is null
  and p.siklus_id=k.siklus_id and (p.periode_id is null or p.periode_id=k.periode_id)
  and (l.id is null or l.deleted_at is null);

create or replace function public.catat_pelunasan_piutang_akun(
  p_piutang uuid,p_tanggal date,p_bagian jsonb,p_pengguna uuid
) returns void language plpgsql set search_path=public as $$
declare q record; b jsonb; v_total bigint; v_baru bigint := 0; v_id uuid; v_akun uuid;
begin
  select * into q from public.penjualan_piutang where id=p_piutang for update;
  if not found or q.status <> 'belum' or q.siklus_id is null then raise exception 'Piutang tidak tersedia'; end if;
  perform 1 from public.siklus where id=q.siklus_id and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  select coalesce(sum(jumlah),0) into v_total from public.penjualan_piutang_pelunasan
    where piutang_id=p_piutang and deleted_at is null;
  if jsonb_array_length(p_bagian)=0 then raise exception 'Pembayaran kosong'; end if;
  for b in select value from jsonb_array_elements(p_bagian) loop
    v_akun := (b->>'akun_id')::uuid;
    if coalesce((b->>'jumlah')::bigint,0)<=0 then raise exception 'Nominal tidak valid'; end if;
    perform 1 from public.akun_dana where id=v_akun and aktif and deleted_at is null
      and ((b->>'metode'='tunai' and jenis='kas') or (b->>'metode'='transfer' and jenis<>'kas')) for update;
    if not found then raise exception 'Akun tidak sesuai metode'; end if;
    v_baru := v_baru+(b->>'jumlah')::bigint;
    if v_total+v_baru>q.jumlah then raise exception 'Pelunasan melebihi piutang'; end if;
    v_id := gen_random_uuid();
    insert into public.penjualan_piutang_pelunasan(id,piutang_id,tanggal,jumlah,metode,created_by)
      values(v_id,p_piutang,p_tanggal,(b->>'jumlah')::bigint,b->>'metode',p_pengguna);
    insert into public.kas_masuk(id,siklus_id,tanggal,sumber,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
      values(gen_random_uuid(),q.siklus_id,p_tanggal,'piutang',v_id,(b->>'jumlah')::bigint,b->>'metode',v_akun,'Pelunasan piutang',p_pengguna);
  end loop;
  if v_total+v_baru=q.jumlah then
    update public.penjualan_piutang set status='lunas',tanggal_bayar=p_tanggal where id=p_piutang;
  end if;
end;
$$;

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
  perform 1 from public.kas_masuk k where k.id in
    (select id from public.penerimaan_panen_tersedia where siklus_id=p_siklus and periode_id is null) for update;
  perform 1 from public.pengeluaran where siklus_id=p_siklus and periode_id is null
    and status_anggaran in ('dalam_pagu','disetujui') for update;
  select coalesce(jsonb_object_agg(id::text,jumlah),'{}'::jsonb) into v_petik
    from public.penerimaan_panen_tersedia where siklus_id=p_siklus and periode_id is null;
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
  update public.kas_masuk set periode_id=v_id where id in
    (select id from public.penerimaan_panen_tersedia where siklus_id=p_siklus and periode_id is null);
  update public.pengeluaran set periode_id=v_id where siklus_id=p_siklus and periode_id is null
    and status_anggaran in ('dalam_pagu','disetujui');
  for b in select value from jsonb_array_elements(p_bagian) loop
    insert into public.periode_bagian(periode_id,pihak,investor_id,pembayaran,bagian_laba)
    values(v_id,b->>'pihak',(b->>'investor_id')::uuid,(b->>'pembayaran')::bigint,(b->>'bagian_laba')::bigint);
  end loop;
  return v_id;
end;
$$;


