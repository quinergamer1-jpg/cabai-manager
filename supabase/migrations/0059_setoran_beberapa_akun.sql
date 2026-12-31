-- Satu setoran dapat diterima ke beberapa akun. Setiap bagian tetap satu baris ledger.
alter table public.setoran add column if not exists kelompok_id uuid;
create index if not exists setoran_kelompok_idx on public.setoran(kelompok_id);

create or replace function public.catat_setoran_akun(
  p_kelompok uuid, p_investor uuid, p_tahap smallint, p_tanggal date,
  p_bagian jsonb, p_bukti text, p_pengguna uuid
) returns uuid language plpgsql set search_path = public as $$
declare v_siklus uuid; v_batas bigint; v_lama bigint; v_total bigint := 0; b jsonb; v_akun uuid; v_baris integer := 0;
begin
  if exists(select 1 from public.setoran where kelompok_id=p_kelompok) then return p_kelompok; end if;
  select siklus_id into v_siklus from public.investor where id=p_investor and deleted_at is null;
  if not found then raise exception 'Investor tidak tersedia'; end if;
  select kebutuhan_tunai into v_batas from public.siklus where id=v_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  perform 1 from public.investor where id=p_investor and deleted_at is null for update;
  select coalesce(sum(s.jumlah),0) into v_lama from public.setoran s
    join public.investor i on i.id=s.investor_id where i.siklus_id=v_siklus and i.deleted_at is null;
  if jsonb_array_length(p_bagian)=0 or p_kelompok is null then raise exception 'Bagian setoran wajib diisi'; end if;
  for b in select value from jsonb_array_elements(p_bagian) loop
    v_akun := (b->>'akun_id')::uuid;
    if coalesce((b->>'jumlah')::bigint,0)<=0 then raise exception 'Nominal tidak valid'; end if;
    perform 1 from public.akun_dana where id=v_akun and aktif and deleted_at is null
      and ((b->>'metode'='tunai' and jenis='kas') or (b->>'metode'='transfer' and jenis<>'kas')) for update;
    if not found then raise exception 'Akun tidak sesuai metode'; end if;
    v_total := v_total + (b->>'jumlah')::bigint;
  end loop;
  if v_lama+v_total>v_batas then raise exception 'Setoran melebihi kebutuhan dana tunai'; end if;
  for b in select value from jsonb_array_elements(p_bagian) loop
    v_baris := v_baris + 1;
    insert into public.setoran(id,kelompok_id,investor_id,tahap,tanggal,jumlah,cara_bayar,akun_id,bukti_ref,created_by)
    values(case when v_baris=1 then p_kelompok else gen_random_uuid() end,p_kelompok,p_investor,p_tahap,p_tanggal,(b->>'jumlah')::bigint,
      b->>'metode',(b->>'akun_id')::uuid,p_bukti,p_pengguna);
  end loop;
  return p_kelompok;
end;
$$;
notify pgrst, 'reload schema';
