-- Buku pembantu dana. Tidak membuat atau memindahkan uang fisik.
create table if not exists public.alokasi_dana_siklus (
  id uuid primary key default gen_random_uuid(),
  akun_id uuid not null references public.akun_dana(id),
  siklus_id uuid not null references public.siklus(id),
  jumlah bigint not null check (jumlah <> 0),
  keterangan text not null,
  created_by uuid references public.pengguna(id),
  created_at timestamptz not null default now()
);
create table if not exists public.kontrol_dana_siklus (
  id boolean primary key default true check (id),
  aktif boolean not null default false,
  aktif_at timestamptz
);
insert into public.kontrol_dana_siklus(id) values (true) on conflict do nothing;
alter table public.alokasi_dana_siklus enable row level security;
alter table public.kontrol_dana_siklus enable row level security;
drop policy if exists pengelola_all on public.alokasi_dana_siklus;
create policy pengelola_all on public.alokasi_dana_siklus for all
  using (public.is_pengelola()) with check (public.is_pengelola());
drop policy if exists pengelola_all on public.kontrol_dana_siklus;
create policy pengelola_all on public.kontrol_dana_siklus for all
  using (public.is_pengelola()) with check (public.is_pengelola());

-- Sumber arus fisik mengikuti pencatatan saldo akun. Alokasi cadangan tidak
-- termasuk arus fisik. Pembayaran cadangan dicatat melalui kas_keluar.
create or replace view public.arus_fisik_siklus with (security_invoker = true) as
select 'kas_masuk'::text as asal, id, akun_id, siklus_id, jumlah::bigint as jumlah
  from public.kas_masuk where deleted_at is null
union all
select 'kas_keluar', id, akun_id, siklus_id, -jumlah
  from public.kas_keluar where deleted_at is null and tujuan <> 'setor_cadangan'
union all
select 'setoran', s.id, s.akun_id, i.siklus_id, s.jumlah
  from public.setoran s join public.investor i on i.id = s.investor_id
union all
select 'talangan', id, akun_id, siklus_id, jumlah
  from public.talangan
union all
select 'pengeluaran', id, akun_id, siklus_id, -total
  from public.pengeluaran where sumber_dana = 'kas'
    and (to_jsonb(pengeluaran)->>'deleted_at') is null
union all
select 'pembelian', id, akun_id, siklus_id, -total
  from public.pembelian where sumber_dana = 'kas'
    and (to_jsonb(pembelian)->>'deleted_at') is null
union all
select 'pembelian_bayar', id, akun_id, siklus_id, -jumlah
  from public.pembelian_bayar where sumber_dana = 'kas' and deleted_at is null;

create or replace view public.saldo_dana_siklus with (security_invoker = true) as
with arus as (
  select akun_id, siklus_id, sum(jumlah)::bigint jumlah
    from public.arus_fisik_siklus group by akun_id, siklus_id
  union all
  select akun_id, siklus_id, jumlah from public.alokasi_dana_siklus
), cad as (
  select m.akun_id, m.siklus_id, case when m.jenis = 'masuk' then m.jumlah else -m.jumlah end jumlah
    from public.cadangan_mutasi m where m.akun_id is not null
  union all
  select l.akun_id, m.siklus_id, case when m.jenis = 'masuk' then l.jumlah else -l.jumlah end
    from public.cadangan_lokasi l join public.cadangan_mutasi m on m.id = l.mutasi_id
), pasangan as (
  select akun_id, siklus_id from arus where akun_id is not null and siklus_id is not null
  union select akun_id, siklus_id from cad
), a as (
  select akun_id, siklus_id, sum(jumlah)::bigint jumlah from arus group by akun_id, siklus_id
), c as (
  select akun_id, siklus_id, sum(jumlah)::bigint jumlah from cad group by akun_id, siklus_id
)
select p.akun_id, p.siklus_id, coalesce(a.jumlah,0)::bigint saldo,
  coalesce(c.jumlah,0)::bigint cadangan,
  (coalesce(a.jumlah,0)-coalesce(c.jumlah,0))::bigint tersedia
from pasangan p left join a using (akun_id,siklus_id) left join c using (akun_id,siklus_id);

create or replace view public.saldo_akun_siklus with (security_invoker = true) as
select a.id akun_id, a.nama, a.aktif,
  (a.saldo_awal + coalesce((select sum(f.jumlah) from public.arus_fisik_siklus f
     where f.akun_id = a.id),0))::bigint saldo_fisik,
  (a.saldo_awal + coalesce((select sum(f.jumlah) from public.arus_fisik_siklus f
     where f.akun_id = a.id and f.siklus_id is null),0)
     - coalesce((select sum(x.jumlah) from public.alokasi_dana_siklus x where x.akun_id = a.id),0))::bigint belum_dialokasikan
from public.akun_dana a where a.deleted_at is null;

-- Pemeriksaan saat aktivasi dan setelah perubahan arus.
create or replace function public.periksa_saldo_dana_akun(p_akun uuid, p_periksa_cadangan boolean default true)
returns void language plpgsql set search_path = public as $$
declare v_fisik bigint; v_belum bigint;
begin
  if p_akun is null then raise exception 'Akun dana wajib dipilih'; end if;
  select saldo_fisik, belum_dialokasikan into v_fisik, v_belum
    from public.saldo_akun_siklus where akun_id = p_akun;
  if not found or v_fisik < 0 or v_belum < 0 then
    raise exception 'Saldo fisik atau saldo belum dialokasikan tidak cukup';
  end if;
  if exists (select 1 from public.saldo_dana_siklus where akun_id = p_akun
    and (saldo < 0 or (p_periksa_cadangan and (cadangan < 0 or tersedia < 0)))) then
    raise exception 'Saldo siklus atau cadangan tidak cukup pada akun ini';
  end if;
end;
$$;

create or replace function public.catat_alokasi_dana_siklus(
  p_akun uuid, p_siklus uuid, p_jumlah bigint, p_keterangan text, p_pengguna uuid
) returns uuid language plpgsql set search_path = public as $$
declare v_id uuid := gen_random_uuid(); v_tersedia bigint;
begin
  perform 1 from public.kontrol_dana_siklus where id for share;
  if p_jumlah is null or p_jumlah = 0 or nullif(trim(p_keterangan),'') is null then
    raise exception 'Nominal dan keterangan wajib diisi';
  end if;
  perform 1 from public.akun_dana where id = p_akun and aktif and deleted_at is null for update;
  if not found then raise exception 'Akun tidak tersedia'; end if;
  perform 1 from public.siklus where id = p_siklus and ditutup_at is null;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  if p_jumlah > 0 then
    select belum_dialokasikan into v_tersedia from public.saldo_akun_siklus where akun_id = p_akun;
  else
    select tersedia into v_tersedia from public.saldo_dana_siklus where akun_id = p_akun and siklus_id = p_siklus;
  end if;
  if coalesce(v_tersedia,0) < abs(p_jumlah) then raise exception 'Saldo untuk alokasi tidak cukup'; end if;
  insert into public.alokasi_dana_siklus(id,akun_id,siklus_id,jumlah,keterangan,created_by)
    values(v_id,p_akun,p_siklus,p_jumlah,trim(p_keterangan),p_pengguna);
  if (select aktif from public.kontrol_dana_siklus where id) then
    perform public.periksa_saldo_dana_akun(p_akun);
  end if;
  return v_id;
end;
$$;

create or replace function public.aktifkan_kontrol_dana_siklus()
returns void language plpgsql set search_path = public as $$
declare v_akun uuid;
begin
  perform 1 from public.kontrol_dana_siklus where id for update;
  if exists (select 1 from public.arus_fisik_siklus where akun_id is null and jumlah <> 0) then
    raise exception 'Ada arus fisik lama tanpa akun. Cocokkan dahulu';
  end if;
  if exists (select 1 from public.cadangan_mutasi m where m.akun_id is null and
    m.jumlah > coalesce((select sum(l.jumlah) from public.cadangan_lokasi l where l.mutasi_id=m.id),0)) then
    raise exception 'Lengkapi lokasi semua mutasi cadangan dahulu';
  end if;
  for v_akun in select id from public.akun_dana where deleted_at is null order by id loop
    perform 1 from public.akun_dana where id = v_akun for update;
    perform public.periksa_saldo_dana_akun(v_akun);
  end loop;
  update public.kontrol_dana_siklus set aktif=true, aktif_at=coalesce(aktif_at,now()) where id;
end;
$$;

create or replace function public.periksa_aktivasi_dana_siklus()
returns trigger language plpgsql set search_path = public as $$
declare v_akun uuid;
begin
  if old.aktif and not new.aktif then raise exception 'Kontrol aktif tidak dapat dimatikan'; end if;
  if new.aktif and not old.aktif then
    if exists (select 1 from public.arus_fisik_siklus where akun_id is null and jumlah <> 0) then
      raise exception 'Ada arus fisik lama tanpa akun. Cocokkan dahulu';
    end if;
    if exists (select 1 from public.cadangan_mutasi m where m.akun_id is null and
      m.jumlah > coalesce((select sum(l.jumlah) from public.cadangan_lokasi l where l.mutasi_id=m.id),0)) then
      raise exception 'Lengkapi lokasi semua mutasi cadangan dahulu';
    end if;
    for v_akun in select id from public.akun_dana where deleted_at is null order by id loop
      perform 1 from public.akun_dana where id=v_akun for update;
      perform public.periksa_saldo_dana_akun(v_akun);
    end loop;
    new.aktif_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists periksa_aktivasi_dana_siklus on public.kontrol_dana_siklus;
create trigger periksa_aktivasi_dana_siklus before update on public.kontrol_dana_siklus
  for each row execute function public.periksa_aktivasi_dana_siklus();

-- Kunci akun yang sama sebelum memeriksa saldo hasil transaksi.
create or replace function public.jaga_saldo_dana_siklus()
returns trigger language plpgsql set search_path = public as $$
declare
  v_lama jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}'::jsonb end;
  v_baru jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}'::jsonb end;
  v_id uuid;
  v_akun uuid;
  v_ada boolean := false;
  v_cad boolean := false;
begin
  -- Serialkan aktivasi dengan transaksi yang sedang berjalan.
  perform 1 from public.kontrol_dana_siklus where id for share;
  if not coalesce((select aktif from public.kontrol_dana_siklus where id),false) then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op = 'UPDATE' and
    (v_lama->'akun_id',v_lama->'siklus_id',v_lama->'investor_id',v_lama->'jumlah',
      v_lama->'total',v_lama->'sumber_dana',v_lama->'deleted_at',v_lama->'tujuan',v_lama->'metode')
    is not distinct from
    (v_baru->'akun_id',v_baru->'siklus_id',v_baru->'investor_id',v_baru->'jumlah',
      v_baru->'total',v_baru->'sumber_dana',v_baru->'deleted_at',v_baru->'tujuan',v_baru->'metode') then
    return new;
  end if;
  if tg_table_name = 'cadangan_mutasi' then
    if tg_op <> 'INSERT' then raise exception 'Mutasi cadangan hanya dapat dibalik'; end if;
    if v_baru->>'akun_id' is null then raise exception 'Lokasi cadangan wajib dipilih'; end if;
    v_cad := true;
  elsif tg_table_name = 'alokasi_dana_siklus' then
    if tg_op <> 'INSERT' then raise exception 'Alokasi hanya dapat dibalik'; end if;
    v_cad := true;
  else
    select exists(select 1 from public.arus_fisik_siklus
      where asal=tg_table_name and id=(v_baru->>'id')::uuid) into v_ada;
    if v_ada and v_baru->>'akun_id' is null then raise exception 'Akun dana wajib dipilih'; end if;
    if not v_ada and tg_op = 'INSERT' then return new; end if;
  end if;
  for v_akun in
    select distinct x from unnest(array[(v_lama->>'akun_id')::uuid,(v_baru->>'akun_id')::uuid]) x
      where x is not null order by x
  loop
    perform 1 from public.akun_dana where id=v_akun for update;
    perform public.periksa_saldo_dana_akun(v_akun);
  end loop;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

-- Pembayaran investor dan talangan mempertahankan tujuan serta referensinya.
create or replace function public.catat_bayar_cadangan(
  p_siklus uuid, p_akun uuid, p_jumlah bigint, p_tanggal date,
  p_tujuan text, p_referensi uuid, p_keterangan text, p_pengguna uuid
) returns uuid language plpgsql set search_path = public as $$
declare v_saldo bigint; v_id uuid := gen_random_uuid();
begin
  perform public.periksa_pemakaian_cadangan(p_siklus,p_akun,p_jumlah);
  select coalesce(sum(case when jenis='masuk' then jumlah else -jumlah end),0)
    into v_saldo from public.cadangan_mutasi where siklus_id=p_siklus;
  insert into public.cadangan_mutasi
    (id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah,akun_id,keterangan,created_by)
  values(gen_random_uuid(),p_siklus,p_tanggal,'keluar',p_jumlah,v_saldo-p_jumlah,
    p_akun,p_keterangan,p_pengguna);
  insert into public.kas_keluar
    (id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
  values(v_id,p_siklus,p_tanggal,p_tujuan,p_referensi,p_jumlah,'cadangan',p_akun,p_keterangan,p_pengguna);
  return v_id;
end;
$$;
create or replace function public.kunci_lokasi_setelah_aktivasi()
returns trigger language plpgsql set search_path = public as $$
begin
  perform 1 from public.kontrol_dana_siklus where id for share;
  if (select aktif from public.kontrol_dana_siklus where id) then
    raise exception 'Lokasi lama sudah disahkan. Gunakan mutasi pembalik untuk koreksi';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
drop trigger if exists kunci_lokasi_setelah_aktivasi on public.cadangan_lokasi;
create trigger kunci_lokasi_setelah_aktivasi before insert or update or delete on public.cadangan_lokasi
  for each row execute function public.kunci_lokasi_setelah_aktivasi();
do $$
declare t text;
begin
  foreach t in array array['kas_masuk','kas_keluar','setoran','talangan','pengeluaran',
    'pembelian','pembelian_bayar','cadangan_mutasi','alokasi_dana_siklus'] loop
    execute format('drop trigger if exists jaga_saldo_siklus on public.%I',t);
    execute format('create trigger jaga_saldo_siklus after insert or update or delete on public.%I
      for each row execute function public.jaga_saldo_dana_siklus()',t);
  end loop;
end;
$$;
create or replace function public.jaga_saldo_awal_akun()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.saldo_awal is distinct from old.saldo_awal and
    (select aktif from public.kontrol_dana_siklus where id) then
    raise exception 'Saldo awal tidak dapat diubah setelah kontrol aktif';
  end if;
  return new;
end;
$$;
drop trigger if exists jaga_saldo_awal_akun on public.akun_dana;
create trigger jaga_saldo_awal_akun before update on public.akun_dana
  for each row execute function public.jaga_saldo_awal_akun();

-- Lepaskan alokasi sumber sebelum transfer fisik, lalu tandai akun tujuan.
create or replace function public.pindah_cadangan_antar_akun(
  p_siklus uuid, p_dari uuid, p_ke uuid, p_jumlah bigint,
  p_tanggal date, p_pengguna uuid, p_catatan text
) returns uuid language plpgsql set search_path = public as $$
declare v_ref uuid; v_saldo bigint;
begin
  if p_dari = p_ke or p_ke is null then raise exception 'Pilih dua akun berbeda'; end if;
  perform public.periksa_pemakaian_cadangan(p_siklus,p_dari,p_jumlah);
  select coalesce(sum(case when jenis='masuk' then jumlah else -jumlah end),0)
    into v_saldo from public.cadangan_mutasi where siklus_id=p_siklus;
  insert into public.cadangan_mutasi
    (id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah,akun_id,keterangan,created_by,created_at)
  values(gen_random_uuid(),p_siklus,p_tanggal,'keluar',p_jumlah,v_saldo-p_jumlah,
    p_dari,'Pindah cadangan ke akun lain',p_pengguna,clock_timestamp());
  v_ref := public.catat_transfer_antar_akun(p_dari,p_ke,p_jumlah,p_siklus,p_tanggal,p_pengguna,p_catatan,0);
  insert into public.cadangan_mutasi
    (id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah,akun_id,keterangan,created_by,created_at)
  values(gen_random_uuid(),p_siklus,p_tanggal,'masuk',p_jumlah,v_saldo,
    p_ke,'Penerimaan pindahan cadangan',p_pengguna,clock_timestamp());
  return v_ref;
end;
$$;
notify pgrst, 'reload schema';
