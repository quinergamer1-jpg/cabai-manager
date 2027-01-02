-- Slip upah memiliki rincian pembayaran per akun/metode/sumber.
-- Semua bagian tetap tersimpan atomik bersama slip, absensi, dan pengeluaran.

alter table public.slip_pembayaran
  drop constraint if exists slip_metode_check;

alter table public.slip_pembayaran
  add constraint slip_metode_check
  check (metode_bayar in ('tunai', 'transfer', 'cadangan', 'campuran'));

create table if not exists public.slip_pembayaran_bagian (
  id uuid primary key default gen_random_uuid(),
  slip_id uuid not null references public.slip_pembayaran(id),
  siklus_id uuid not null references public.siklus(id),
  akun_id uuid not null references public.akun_dana(id),
  jumlah bigint not null check (jumlah > 0),
  sumber_dana text not null check (sumber_dana in ('kas', 'cadangan')),
  metode text check (metode in ('tunai', 'transfer')),
  created_by uuid references public.pengguna(id),
  created_at timestamptz not null default now(),
  constraint slip_pembayaran_bagian_sumber_metode_check check (
    (sumber_dana = 'kas' and metode is not null)
    or (sumber_dana = 'cadangan' and metode is null)
  )
);

create index if not exists slip_pembayaran_bagian_slip_idx
  on public.slip_pembayaran_bagian(slip_id);
create index if not exists slip_pembayaran_bagian_siklus_idx
  on public.slip_pembayaran_bagian(siklus_id, akun_id);

alter table public.slip_pembayaran_bagian enable row level security;
drop policy if exists pengelola_all on public.slip_pembayaran_bagian;
create policy pengelola_all on public.slip_pembayaran_bagian
  for all using (public.is_pengelola()) with check (public.is_pengelola());

drop trigger if exists ledger_slip_pembayaran_bagian on public.slip_pembayaran_bagian;
create trigger ledger_slip_pembayaran_bagian
  before update or delete on public.slip_pembayaran_bagian
  for each row execute function public.tolak_ubah_ledger();

create or replace function public.bayar_upah_terpadu(
  p_slip jsonb,
  p_pembayaran jsonb,
  p_pengeluaran jsonb
) returns table(id uuid, token_akses uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slip uuid;
  v_token uuid;
  v_total bigint := 0;
  v_total_bagian bigint := 0;
  v_pengeluaran bigint := 0;
  v_siklus uuid;
  v_pekerja uuid;
  v_bagian jsonb;
  v_metode text;
  v_sumber text;
  v_jenis_akun text;
  v_tersedia bigint;
  r record;
  a public.absensi%rowtype;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_slip) is distinct from 'object'
     or jsonb_typeof(p_pembayaran) is distinct from 'array'
     or jsonb_array_length(p_pembayaran) = 0
     or jsonb_typeof(p_slip->'rincian') is distinct from 'array'
     or jsonb_typeof(p_pengeluaran) is distinct from 'array'
     or jsonb_array_length(p_pengeluaran) = 0 then
    raise exception 'Rincian pembayaran upah tidak valid';
  end if;
  if jsonb_array_length(p_slip->'rincian') <> jsonb_array_length(p_pembayaran)
     or jsonb_array_length(p_slip->'rincian') <> coalesce((p_slip->>'jumlah_catatan')::integer, 0) then
    raise exception 'Jumlah rincian slip tidak sama dengan catatan pembayaran';
  end if;
  if exists (
    select 1 from (
      (select (x->>'absensi_id')::uuid absensi_id, (x->>'dibayar')::bigint dibayar
       from jsonb_array_elements(p_slip->'rincian') x
       except
       select (x->>'absensi_id')::uuid, (x->>'dibayar')::bigint
       from jsonb_array_elements(p_pembayaran) x)
      union all
      (select (x->>'absensi_id')::uuid, (x->>'dibayar')::bigint
       from jsonb_array_elements(p_pembayaran) x
       except
       select (x->>'absensi_id')::uuid, (x->>'dibayar')::bigint
       from jsonb_array_elements(p_slip->'rincian') x)
    ) beda
  ) then raise exception 'Rincian slip tidak cocok dengan pembayaran absensi'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_pembayaran) x
    group by x->>'absensi_id' having count(*) > 1
  ) then raise exception 'Catatan absensi ganda dalam satu slip'; end if;

  -- Kunci absensi, pastikan satu slip hanya untuk satu pekerja dan satu siklus.
  for r in
    select (x->>'absensi_id')::uuid absensi_id, (x->>'dibayar')::bigint dibayar
    from jsonb_array_elements(p_pembayaran) x
    order by (x->>'absensi_id')::uuid
  loop
    select * into a from public.absensi where absensi.id = r.absensi_id for update;
    if not found then raise exception 'Catatan absensi tidak ditemukan'; end if;
    if a.siklus_id is null then raise exception 'Upah harus tertaut ke siklus'; end if;
    if v_siklus is null then
      v_siklus := a.siklus_id;
      v_pekerja := a.pekerja_id;
    elsif a.siklus_id <> v_siklus or a.pekerja_id <> v_pekerja then
      raise exception 'Satu slip hanya boleh memuat satu pekerja dan satu siklus';
    end if;
    if coalesce(r.dibayar, 0) <= 0 or coalesce(a.terbayar, 0) + r.dibayar > a.upah then
      raise exception 'Nominal pembayaran melebihi sisa upah';
    end if;
    v_total := v_total + r.dibayar;
  end loop;
  if v_total <= 0 or v_total <> (p_slip->>'total_upah')::bigint then
    raise exception 'Total slip tidak sama dengan rincian pembayaran';
  end if;
  if (p_slip->>'siklus_id')::uuid is distinct from v_siklus
     or (p_slip->>'pekerja_id')::uuid is distinct from v_pekerja then
    raise exception 'Pekerja atau siklus slip tidak cocok dengan absensi';
  end if;

  v_bagian := p_slip->'bagian_pembayaran';
  -- Kompatibilitas untuk aplikasi lama: ambil pembagian dari baris pengeluaran.
  if v_bagian is null or v_bagian = 'null'::jsonb then
    select coalesce(jsonb_agg(jsonb_build_object(
      'jumlah', (x->>'total')::bigint,
      'metode', nullif(x->>'metode', ''),
      'sumber_dana', x->>'sumber_dana',
      'akun_id', x->>'akun_id'
    )), '[]'::jsonb) into v_bagian
    from jsonb_array_elements(p_pengeluaran) x;
  end if;
  if jsonb_typeof(v_bagian) <> 'array' or jsonb_array_length(v_bagian) = 0 then
    raise exception 'Pilih minimal satu bagian pembayaran upah';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_bagian) x
    where coalesce((x->>'jumlah')::bigint, 0) <= 0
       or nullif(x->>'akun_id', '') is null
       or x->>'sumber_dana' is null
       or x->>'sumber_dana' not in ('kas', 'cadangan')
       or (x->>'sumber_dana' = 'kas' and (nullif(x->>'metode', '') is null or x->>'metode' not in ('tunai', 'transfer')))
       or (x->>'sumber_dana' = 'cadangan' and nullif(x->>'metode', '') is not null)
  ) then raise exception 'Ada bagian pembayaran tanpa akun, nominal, atau metode yang cocok'; end if;

  select coalesce(sum((x->>'jumlah')::bigint), 0) into v_total_bagian
  from jsonb_array_elements(v_bagian) x;
  if v_total_bagian <> v_total then
    raise exception 'Total bagian akun tidak sama dengan total upah';
  end if;

  if exists (
    select 1
    from (
      (select (x->>'akun_id')::uuid akun_id, x->>'sumber_dana' sumber,
              nullif(x->>'metode','') metode, sum((x->>'jumlah')::bigint) jumlah
       from jsonb_array_elements(v_bagian) x
       group by (x->>'akun_id')::uuid, x->>'sumber_dana', nullif(x->>'metode','')
       except
       select nullif(x->>'akun_id','')::uuid, x->>'sumber_dana',
              nullif(x->>'metode',''), sum((x->>'total')::bigint)
       from jsonb_array_elements(p_pengeluaran) x
       group by nullif(x->>'akun_id','')::uuid, x->>'sumber_dana', nullif(x->>'metode',''))
      union all
      (select nullif(x->>'akun_id','')::uuid, x->>'sumber_dana',
              nullif(x->>'metode',''), sum((x->>'total')::bigint)
       from jsonb_array_elements(p_pengeluaran) x
       group by nullif(x->>'akun_id','')::uuid, x->>'sumber_dana', nullif(x->>'metode','')
       except
       select (x->>'akun_id')::uuid, x->>'sumber_dana',
              nullif(x->>'metode',''), sum((x->>'jumlah')::bigint)
       from jsonb_array_elements(v_bagian) x
       group by (x->>'akun_id')::uuid, x->>'sumber_dana', nullif(x->>'metode',''))
    ) beda
  ) then raise exception 'Rincian pengeluaran tidak sama dengan rincian pembayaran'; end if;
  select coalesce(sum((x->>'total')::bigint), 0) into v_pengeluaran
  from jsonb_array_elements(p_pengeluaran) x;
  if v_pengeluaran <> v_total then
    raise exception 'Total pengeluaran upah tidak sama dengan nominal slip';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_pengeluaran) x
    where nullif(x->>'siklus_id','')::uuid is distinct from v_siklus
       or nullif(x->>'akun_id','') is null
       or coalesce((x->>'total')::bigint, 0) <= 0
       or x->>'sumber_dana' is null
       or x->>'sumber_dana' not in ('kas','cadangan')
       or (x->>'sumber_dana' = 'kas' and (nullif(x->>'metode','') is null or x->>'metode' not in ('tunai','transfer')))
       or (x->>'sumber_dana' = 'cadangan' and nullif(x->>'metode','') is not null)
  ) then raise exception 'Rincian pengeluaran slip tidak valid atau siklusnya berbeda'; end if;

  -- Kunci akun dalam urutan tetap, kemudian cek jenis dan saldo siklus gabungan.
  for r in
    select distinct (x->>'akun_id')::uuid akun_id
    from jsonb_array_elements(v_bagian) x
    order by 1
  loop
    select ad.jenis into v_jenis_akun from public.akun_dana ad
    where ad.id = r.akun_id and ad.aktif and ad.deleted_at is null
    for update;
    if not found then raise exception 'Akun pembayaran tidak aktif'; end if;
    if exists (
      select 1 from jsonb_array_elements(v_bagian) x
      where (x->>'akun_id')::uuid = r.akun_id and x->>'sumber_dana' = 'kas'
        and not (
          ((x->>'metode' = 'tunai') and v_jenis_akun = 'kas')
          or ((x->>'metode' = 'transfer') and v_jenis_akun in ('bank','ewallet'))
        )
    ) then raise exception 'Akun tidak sesuai metode pembayaran'; end if;
  end loop;

  for r in
    select (x->>'akun_id')::uuid akun_id, sum((x->>'jumlah')::bigint) jumlah
    from jsonb_array_elements(v_bagian) x
    where x->>'sumber_dana' = 'kas'
    group by (x->>'akun_id')::uuid
    order by (x->>'akun_id')::uuid
  loop
    select coalesce(tersedia, 0) into v_tersedia
    from public.saldo_dana_siklus
    where akun_id = r.akun_id and siklus_id = v_siklus;
    if coalesce(v_tersedia, 0) < r.jumlah then
      raise exception 'Saldo tersedia siklus tidak cukup pada akun pembayaran';
    end if;
  end loop;
  for r in
    select (x->>'akun_id')::uuid akun_id, sum((x->>'jumlah')::bigint) jumlah
    from jsonb_array_elements(v_bagian) x
    where x->>'sumber_dana' = 'cadangan'
    group by (x->>'akun_id')::uuid
    order by (x->>'akun_id')::uuid
  loop
    perform public.periksa_pemakaian_cadangan(v_siklus, r.akun_id, r.jumlah::bigint);
  end loop;

  select case when count(distinct coalesce(nullif(x->>'metode',''), 'cadangan')) > 1 then 'campuran'
              else max(coalesce(nullif(x->>'metode',''), 'cadangan')) end
    into v_metode from jsonb_array_elements(v_bagian) x;
  select case when count(distinct x->>'sumber_dana') > 1 then 'campuran'
              else max(x->>'sumber_dana') end
    into v_sumber from jsonb_array_elements(v_bagian) x;

  insert into public.slip_pembayaran(
    pekerja_id,nama_pekerja,siklus_id,total_upah,jumlah_catatan,rincian,
    metode_bayar,sumber_dana,created_by
  ) values(
    v_pekerja,p_slip->>'nama_pekerja',v_siklus,v_total,
    (p_slip->>'jumlah_catatan')::integer,coalesce(p_slip->'rincian','[]'::jsonb),
    v_metode,v_sumber,nullif(p_slip->>'created_by','')::uuid
  ) returning slip_pembayaran.id,slip_pembayaran.token_akses into v_slip,v_token;

  insert into public.slip_pembayaran_bagian(slip_id,siklus_id,akun_id,jumlah,sumber_dana,metode,created_by)
  select v_slip,v_siklus,(x->>'akun_id')::uuid,(x->>'jumlah')::bigint,
         x->>'sumber_dana',nullif(x->>'metode',''),nullif(p_slip->>'created_by','')::uuid
  from jsonb_array_elements(v_bagian) x;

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
  perform public.simpan_pengeluaran_akun(p_pengeluaran);
  return query select v_slip,v_token;
end;
$$;

create or replace function public.publik_slip_by_token(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_pembayaran json;
begin
  select * into r from public.slip_pembayaran
  where token_akses = p_token and deleted_at is null;
  if not found then return null; end if;
  select coalesce(json_agg(json_build_object(
    'jumlah', b.jumlah,
    'sumber_dana', b.sumber_dana,
    'metode', b.metode,
    'akun', a.nama
  ) order by a.nama, b.id), '[]'::json)
  into v_pembayaran
  from public.slip_pembayaran_bagian b
  join public.akun_dana a on a.id = b.akun_id
  where b.slip_id = r.id;
  return json_build_object(
    'id', r.id,
    'nama_pekerja', r.nama_pekerja,
    'total_upah', r.total_upah,
    'jumlah_catatan', r.jumlah_catatan,
    'rincian', r.rincian,
    'metode_bayar', r.metode_bayar,
    'pembayaran', v_pembayaran,
    'created_at', r.created_at,
    'status_ttd', r.status_ttd,
    'ttd_pekerja', r.ttd_pekerja,
    'ttd_pada', r.ttd_pada
  );
end;
$$;

notify pgrst, 'reload schema';
