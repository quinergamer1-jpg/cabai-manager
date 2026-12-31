-- Tetapkan pemilik kontribusi non-tunai agar porsi 40% dapat dibobotkan
-- kepada pengelola atau investor yang menyumbangkan aset tersebut.
alter table public.kontribusi_non_tunai
  add column if not exists investor_id uuid references public.investor(id);
create index if not exists kontribusi_non_tunai_investor_idx
  on public.kontribusi_non_tunai(siklus_id,investor_id);
alter table public.penutupan_porsi
  add column if not exists kontribusi_non_tunai bigint not null default 0;

create or replace function public.catat_kontribusi_non_tunai_berpihak(
  p_siklus uuid,p_tanggal date,p_kategori text,p_uraian text,p_nilai bigint,
  p_bukti text,p_pengguna uuid,p_referensi uuid,p_investor uuid
) returns uuid language plpgsql set search_path=public as $$
declare
  s public.siklus%rowtype;
  v_total bigint;
  v_tunai bigint;
  v_id uuid := gen_random_uuid();
  v_pemilik uuid := p_investor;
  v_pemilik_asal uuid;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  select * into s from public.siklus where id=p_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  if p_tanggal is null or nullif(trim(p_kategori),'') is null or nullif(trim(p_uraian),'') is null or p_nilai=0 then
    raise exception 'Tanggal, kategori, uraian dan nilai wajib diisi';
  end if;
  if exists(select 1 from public.periode where siklus_id=p_siklus) then
    raise exception 'Kontribusi tidak bisa diubah setelah rekap dimulai';
  end if;
  if v_pemilik is not null and not exists(
    select 1 from public.investor where id=v_pemilik and siklus_id=p_siklus and deleted_at is null
  ) then raise exception 'Investor kontribusi tidak cocok dengan siklus'; end if;
  if p_referensi is null then
    if p_nilai<0 then raise exception 'Nilai kontribusi harus positif'; end if;
  else
    select investor_id into v_pemilik_asal from public.kontribusi_non_tunai
      where id=p_referensi and siklus_id=p_siklus and jenis='kontribusi' and nilai=-p_nilai for update;
    if not found or v_pemilik_asal is distinct from p_investor or
       exists(select 1 from public.kontribusi_non_tunai where referensi_id=p_referensi and jenis='pembalik') then
      raise exception 'Pembalik harus cocok dengan kontribusi asal dan pemiliknya';
    end if;
  end if;
  select coalesce(sum(nilai),0) into v_total from public.kontribusi_non_tunai where siklus_id=p_siklus;
  select coalesce(sum(st.jumlah),0) into v_tunai from public.setoran st
    join public.investor i on i.id=st.investor_id
    where i.siklus_id=p_siklus and i.deleted_at is null;
  if v_total+p_nilai<0 or v_total+p_nilai+v_tunai>s.kebutuhan_modal then
    raise exception 'Kontribusi melebihi total modal atau membuat nilai negatif';
  end if;
  insert into public.kontribusi_non_tunai(id,siklus_id,tanggal,kategori,uraian,nilai,jenis,
      referensi_id,bukti_ref,created_by,investor_id)
    values(v_id,p_siklus,p_tanggal,trim(p_kategori),trim(p_uraian),p_nilai,
      case when p_nilai>0 then 'kontribusi' else 'pembalik' end,p_referensi,
      nullif(trim(p_bukti),''),p_pengguna,v_pemilik);
  update public.siklus set aset_nilai=v_total+p_nilai where id=p_siklus;
  return v_id;
end;
$$;
notify pgrst,'reload schema';
