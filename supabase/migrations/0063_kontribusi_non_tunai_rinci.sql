-- Jejak kontribusi modal non-tunai pengelola, terpisah dari arus uang.
create table if not exists public.kontribusi_non_tunai (
  id uuid primary key default gen_random_uuid(),
  siklus_id uuid not null references public.siklus(id),
  tanggal date not null,
  kategori text not null,
  uraian text not null,
  nilai bigint not null check (nilai <> 0),
  jenis text not null check (jenis in ('kontribusi','pembalik')),
  referensi_id uuid references public.kontribusi_non_tunai(id),
  bukti_ref text,
  created_by uuid references public.pengguna(id),
  created_at timestamptz not null default now(),
  check ((jenis='kontribusi' and nilai>0 and referensi_id is null)
      or (jenis='pembalik' and nilai<0 and referensi_id is not null))
);
create unique index if not exists kontribusi_non_tunai_satu_pembalik
  on public.kontribusi_non_tunai(referensi_id) where jenis='pembalik';
alter table public.kontribusi_non_tunai enable row level security;
drop policy if exists pengelola_all on public.kontribusi_non_tunai;
create policy pengelola_all on public.kontribusi_non_tunai for all
  using (public.is_pengelola()) with check (public.is_pengelola());

create or replace function public.catat_kontribusi_non_tunai(
  p_siklus uuid,p_tanggal date,p_kategori text,p_uraian text,p_nilai bigint,
  p_bukti text,p_pengguna uuid,p_referensi uuid default null
) returns uuid language plpgsql set search_path=public as $$
declare s record; v_total bigint; v_investor bigint; v_id uuid := gen_random_uuid();
begin
  select * into s from public.siklus where id=p_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  if nullif(trim(p_kategori),'') is null or nullif(trim(p_uraian),'') is null or p_nilai=0 then
    raise exception 'Kategori, uraian dan nilai wajib diisi';
  end if;
  if exists(select 1 from public.periode where siklus_id=p_siklus) then
    raise exception 'Kontribusi tidak bisa diubah setelah rekap dimulai';
  end if;
  if p_referensi is null then
    if p_nilai<0 then raise exception 'Nilai kontribusi harus positif'; end if;
  else
    if p_nilai>0 or exists(select 1 from public.kontribusi_non_tunai where referensi_id=p_referensi and jenis='pembalik')
      or not exists(select 1 from public.kontribusi_non_tunai where id=p_referensi
       and siklus_id=p_siklus and jenis='kontribusi' and nilai=-p_nilai) then
      raise exception 'Pembalik harus sama dengan kontribusi asal';
    end if;
  end if;
  select coalesce(sum(nilai),0) into v_total from public.kontribusi_non_tunai where siklus_id=p_siklus;
  select coalesce(sum(jumlah),0) into v_investor from public.setoran x join public.investor i on i.id=x.investor_id
    where i.siklus_id=p_siklus and i.deleted_at is null;
  if v_total+p_nilai<0 or v_total+p_nilai+v_investor>s.kebutuhan_modal then
    raise exception 'Kontribusi melebihi total modal atau membuat nilai negatif';
  end if;
  insert into public.kontribusi_non_tunai(id,siklus_id,tanggal,kategori,uraian,nilai,jenis,referensi_id,bukti_ref,created_by)
    values(v_id,p_siklus,p_tanggal,trim(p_kategori),trim(p_uraian),p_nilai,
      case when p_nilai>0 then 'kontribusi' else 'pembalik' end,p_referensi,nullif(trim(p_bukti),''),p_pengguna);
  update public.siklus set aset_nilai=v_total+p_nilai where id=p_siklus;
  return v_id;
end;
$$;
notify pgrst, 'reload schema';
