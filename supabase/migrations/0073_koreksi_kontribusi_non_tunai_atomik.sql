-- Koreksi kontribusi non-tunai dalam satu transaksi database.
-- Baris asal tetap menjadi riwayat; nilai siklus selalu diselaraskan dengan ledger.
create or replace function public.koreksi_kontribusi_non_tunai_berpihak(
  p_siklus uuid,
  p_asal uuid,
  p_tanggal date,
  p_kategori text,
  p_uraian text,
  p_nilai bigint,
  p_bukti text,
  p_pengguna uuid,
  p_investor uuid
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  s public.siklus%rowtype;
  asal public.kontribusi_non_tunai%rowtype;
  v_total bigint;
  v_tunai bigint;
  v_id uuid := gen_random_uuid();
begin
  if not public.is_pengelola() then
    raise exception 'Akses pengelola diperlukan';
  end if;

  select * into s
  from public.siklus
  where id = p_siklus and ditutup_at is null
  for update;
  if not found then
    raise exception 'Siklus tidak aktif';
  end if;

  if exists(select 1 from public.periode where siklus_id = p_siklus) then
    raise exception 'Kontribusi tidak bisa dikoreksi setelah rekap dimulai';
  end if;

  select * into asal
  from public.kontribusi_non_tunai
  where id = p_asal and siklus_id = p_siklus and jenis = 'kontribusi'
  for update;
  if not found then
    raise exception 'Rincian kontribusi asal tidak ditemukan';
  end if;

  if exists(
    select 1 from public.kontribusi_non_tunai
    where referensi_id = p_asal and jenis = 'pembalik'
  ) then
    raise exception 'Rincian kontribusi ini sudah dikoreksi';
  end if;

  if p_tanggal is null or nullif(trim(p_kategori), '') is null
     or nullif(trim(p_uraian), '') is null or p_nilai <= 0 then
    raise exception 'Tanggal, kategori, uraian, dan nilai positif wajib diisi';
  end if;

  if p_investor is not null and not exists(
    select 1 from public.investor
    where id = p_investor and siklus_id = p_siklus and deleted_at is null
  ) then
    raise exception 'Investor kontribusi tidak cocok dengan siklus';
  end if;

  select coalesce(sum(nilai), 0) into v_total
  from public.kontribusi_non_tunai
  where siklus_id = p_siklus;

  select coalesce(sum(st.jumlah), 0) into v_tunai
  from public.setoran st
  join public.investor i on i.id = st.investor_id
  where i.siklus_id = p_siklus and i.deleted_at is null;

  if v_total - asal.nilai + p_nilai < 0
     or v_total - asal.nilai + p_nilai + v_tunai > s.kebutuhan_modal then
    raise exception 'Nilai koreksi melebihi kebutuhan modal atau membuat total negatif';
  end if;

  insert into public.kontribusi_non_tunai(
    siklus_id, tanggal, kategori, uraian, nilai, jenis, referensi_id,
    bukti_ref, created_by, investor_id
  ) values (
    p_siklus, (now() at time zone 'UTC')::date, asal.kategori,
    'Pembalik koreksi: ' || asal.uraian, -asal.nilai, 'pembalik', asal.id,
    null, p_pengguna, asal.investor_id
  );

  insert into public.kontribusi_non_tunai(
    id, siklus_id, tanggal, kategori, uraian, nilai, jenis, referensi_id,
    bukti_ref, created_by, investor_id
  ) values (
    v_id, p_siklus, p_tanggal, trim(p_kategori), trim(p_uraian), p_nilai,
    'kontribusi', null, nullif(trim(p_bukti), ''), p_pengguna, p_investor
  );

  update public.siklus
  set aset_nilai = v_total - asal.nilai + p_nilai
  where id = p_siklus;

  return v_id;
end;
$$;

notify pgrst, 'reload schema';

-- Cegah perubahan angka agregat siklus yang tidak didukung ledger rincian.
create or replace function public.validasi_total_aset_siklus_dari_ledger()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_total bigint;
begin
  select coalesce(sum(nilai), 0) into v_total
  from public.kontribusi_non_tunai
  where siklus_id = new.id;

  if new.aset_nilai is distinct from v_total then
    raise exception 'Nilai aset siklus harus sama dengan total ledger kontribusi non-tunai (%)', v_total;
  end if;
  return new;
end;
$$;

drop trigger if exists siklus_aset_nilai_harus_sesuai_ledger on public.siklus;
create trigger siklus_aset_nilai_harus_sesuai_ledger
before update of aset_nilai on public.siklus
for each row execute function public.validasi_total_aset_siklus_dari_ledger();

create or replace function public.tolak_perubahan_ledger_kontribusi_non_tunai()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Ledger kontribusi non-tunai hanya bisa dikoreksi dengan entri pembalik';
end;
$$;

drop trigger if exists kontribusi_non_tunai_append_only on public.kontribusi_non_tunai;
create trigger kontribusi_non_tunai_append_only
before update or delete on public.kontribusi_non_tunai
for each row execute function public.tolak_perubahan_ledger_kontribusi_non_tunai();

notify pgrst, 'reload schema';
