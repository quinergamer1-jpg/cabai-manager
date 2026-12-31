-- Pembayaran riil untuk 60% pengelola dan kontribusi asetnya di kelompok 40%.
create table if not exists public.pembayaran_pengelola (
  id uuid primary key default gen_random_uuid(),
  siklus_id uuid not null references public.siklus(id),
  pihak text not null check (pihak in ('pengelola','aset_pengelola')),
  jenis text not null check (jenis in ('modal','laba')),
  jumlah bigint not null check (jumlah > 0),
  sumber text not null check (sumber in ('kas','cadangan')),
  metode text,
  akun_id uuid not null references public.akun_dana(id),
  tanggal date not null,
  periode_id uuid references public.periode(id),
  penutupan_id uuid references public.penutupan(id),
  kas_keluar_id uuid references public.kas_keluar(id),
  keterangan text,
  created_by uuid references public.pengguna(id),
  created_at timestamptz not null default now(),
  check ((periode_id is null) <> (penutupan_id is null)),
  check (pihak <> 'pengelola' or jenis = 'laba'),
  check ((sumber='kas' and metode in ('tunai','transfer')) or (sumber='cadangan' and metode='cadangan'))
);
create index if not exists pembayaran_pengelola_siklus_idx on public.pembayaran_pengelola(siklus_id,tanggal desc);
alter table public.pembayaran_pengelola enable row level security;
drop policy if exists pengelola_all on public.pembayaran_pengelola;
create policy pengelola_all on public.pembayaran_pengelola for all
  using (public.is_pengelola()) with check (public.is_pengelola());

create or replace function public.bayar_pihak_pengelola_terpadu(
  p_siklus uuid,
  p_pihak text,
  p_jenis text,
  p_tanggal date,
  p_bagian jsonb,
  p_periode uuid default null,
  p_penutupan uuid default null,
  p_pengguna uuid default null
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_hak bigint;
  v_sudah bigint;
  v_hak_modal bigint := 0;
  v_hak_laba bigint := 0;
  v_sudah_modal bigint := 0;
  v_sudah_laba bigint := 0;
  v_minta_modal bigint := 0;
  v_minta_laba bigint := 0;
  v_siklus_tutup timestamptz;
  v_tersedia bigint;
  v_saldo_cadangan bigint;
  v_id uuid;
  v_keluar uuid;
  b jsonb;
  a record;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if p_pihak not in ('pengelola','aset_pengelola') or p_jenis not in ('modal','laba','gabungan') or
      (p_pihak='pengelola' and p_jenis='modal') or p_tanggal is null or
      jsonb_typeof(p_bagian)<>'array' or jsonb_array_length(p_bagian)=0 or
      ((p_periode is null)=(p_penutupan is null)) then
    raise exception 'Tujuan atau rincian pembayaran tidak valid';
  end if;
  select ditutup_at into v_siklus_tutup from public.siklus where id=p_siklus for update;
  if not found then raise exception 'Siklus tidak ditemukan'; end if;

  if p_periode is not null then
    if v_siklus_tutup is not null then raise exception 'Siklus sudah ditutup'; end if;
    perform 1 from public.periode where id=p_periode and siklus_id=p_siklus for update;
    if not found then raise exception 'Periode tidak cocok dengan siklus'; end if;
    select coalesce(sum(pembayaran),0),coalesce(sum(bagian_laba),0)
      into v_hak_modal,v_hak_laba from public.periode_bagian
      where periode_id=p_periode and pihak=case when p_pihak='pengelola' then 'pengelola' else 'Aset Pengelola' end;
    select coalesce(sum(jumlah) filter(where jenis='modal'),0),coalesce(sum(jumlah) filter(where jenis='laba'),0)
      into v_sudah_modal,v_sudah_laba from public.pembayaran_pengelola
      where periode_id=p_periode and pihak=p_pihak;
  else
    if v_siklus_tutup is null then raise exception 'Pembayaran penutupan hanya untuk siklus yang ditutup'; end if;
    perform 1 from public.penutupan where id=p_penutupan and siklus_id=p_siklus for update;
    if not found then raise exception 'Penutupan tidak cocok dengan siklus'; end if;
    if p_pihak='pengelola' then
      if p_jenis='modal' then raise exception 'Pengelola hanya memiliki hak laba 60%%'; end if;
      select hak_pengelola_total into v_hak_laba from public.penutupan where id=p_penutupan;
    else
      select hak_modal,bagian_laba into v_hak_modal,v_hak_laba
        from public.penutupan_aset_pengelola where penutupan_id=p_penutupan;
    end if;
    select coalesce(sum(jumlah) filter(where jenis='modal'),0),coalesce(sum(jumlah) filter(where jenis='laba'),0)
      into v_sudah_modal,v_sudah_laba from public.pembayaran_pengelola
      where siklus_id=p_siklus and pihak=p_pihak;
  end if;
  v_hak_modal := coalesce(v_hak_modal,0); v_hak_laba := coalesce(v_hak_laba,0);
  select coalesce(sum((x->>'jumlah')::bigint) filter(where x->>'jenis'='modal'),0),
         coalesce(sum((x->>'jumlah')::bigint) filter(where x->>'jenis'='laba'),0)
    into v_minta_modal,v_minta_laba from jsonb_array_elements(p_bagian) x;
  if (p_pihak='pengelola' and v_minta_modal>0) or
     v_minta_modal>v_hak_modal-v_sudah_modal or v_minta_laba>v_hak_laba-v_sudah_laba or
     v_minta_modal+v_minta_laba<=0 then
    raise exception 'Pembayaran melebihi sisa hak modal atau laba';
  end if;

  for a in select (x->>'akun_id')::uuid akun_id from jsonb_array_elements(p_bagian) x
    group by (x->>'akun_id')::uuid order by (x->>'akun_id')::uuid
  loop
    perform 1 from public.akun_dana where id=a.akun_id and aktif and deleted_at is null for update;
    if not found then raise exception 'Akun pembayaran tidak aktif'; end if;
  end loop;

  for a in
    select (x->>'sumber') sumber,(x->>'akun_id')::uuid akun_id,sum((x->>'jumlah')::bigint) jumlah
    from jsonb_array_elements(p_bagian) x group by (x->>'sumber'),(x->>'akun_id')::uuid
  loop
    if a.jumlah<=0 or a.akun_id is null or a.sumber not in ('kas','cadangan') then
      raise exception 'Bagian pembayaran tidak valid';
    end if;
    if a.sumber='kas' then
      select coalesce(tersedia,0) into v_tersedia from public.saldo_dana_siklus
        where akun_id=a.akun_id and siklus_id=p_siklus;
      if coalesce(v_tersedia,0)<a.jumlah then raise exception 'Saldo akun tidak cukup'; end if;
    else
      select coalesce(cadangan,0) into v_saldo_cadangan from public.saldo_dana_siklus
        where akun_id=a.akun_id and siklus_id=p_siklus;
      if coalesce(v_saldo_cadangan,0)<a.jumlah then raise exception 'Saldo cadangan pada akun tidak cukup'; end if;
    end if;
  end loop;
  for b in select value from jsonb_array_elements(p_bagian) loop
    if coalesce((b->>'jumlah')::bigint,0)<=0 or b->>'sumber' not in ('kas','cadangan') or
      nullif(b->>'akun_id','') is null then raise exception 'Bagian pembayaran tidak valid'; end if;
    if b->>'sumber'='kas' and not (
      ((b->>'metode'='tunai') and exists(select 1 from public.akun_dana where id=(b->>'akun_id')::uuid and jenis='kas')) or
      ((b->>'metode'='transfer') and exists(select 1 from public.akun_dana where id=(b->>'akun_id')::uuid and jenis<>'kas'))
    ) then raise exception 'Akun tidak sesuai metode pembayaran'; end if;
    v_id := gen_random_uuid();
    if b->>'sumber'='cadangan' and v_siklus_tutup is null then
      v_keluar := public.catat_bayar_cadangan(p_siklus,(b->>'akun_id')::uuid,(b->>'jumlah')::bigint,
        p_tanggal,'pembayaran_'||p_pihak||'_'||p_jenis,v_id,'Pembayaran '||p_pihak||' ('||p_jenis||')',p_pengguna);
    elsif b->>'sumber'='cadangan' then
      select coalesce(sum(case when jenis='masuk' then jumlah else -jumlah end),0)-((b->>'jumlah')::bigint)
        into v_saldo_cadangan from public.cadangan_mutasi where siklus_id=p_siklus and akun_id=(b->>'akun_id')::uuid;
      insert into public.cadangan_mutasi(id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah,akun_id,keterangan,created_by)
        values(gen_random_uuid(),p_siklus,p_tanggal,'keluar',(b->>'jumlah')::bigint,v_saldo_cadangan,
          (b->>'akun_id')::uuid,'Pembayaran '||p_pihak||' ('||p_jenis||')',p_pengguna);
      v_keluar := gen_random_uuid();
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
        values(v_keluar,p_siklus,p_tanggal,'pembayaran_'||p_pihak||'_'||p_jenis,v_id,
          (b->>'jumlah')::bigint,'cadangan',(b->>'akun_id')::uuid,'Pembayaran '||p_pihak||' ('||p_jenis||')',p_pengguna);
    else
      v_keluar := gen_random_uuid();
      insert into public.kas_keluar(id,siklus_id,tanggal,tujuan,referensi_id,jumlah,metode,akun_id,keterangan,created_by)
        values(v_keluar,p_siklus,p_tanggal,'pembayaran_'||p_pihak||'_'||p_jenis,v_id,
          (b->>'jumlah')::bigint,b->>'metode',(b->>'akun_id')::uuid,'Pembayaran '||p_pihak||' ('||p_jenis||')',p_pengguna);
    end if;
    insert into public.pembayaran_pengelola(id,siklus_id,pihak,jenis,jumlah,sumber,metode,akun_id,tanggal,
      periode_id,penutupan_id,kas_keluar_id,keterangan,created_by)
    values(v_id,p_siklus,p_pihak,b->>'jenis',(b->>'jumlah')::bigint,b->>'sumber',
      case when b->>'sumber'='cadangan' then 'cadangan' else b->>'metode' end,
      (b->>'akun_id')::uuid,p_tanggal,p_periode,p_penutupan,v_keluar,
      'Pembayaran '||p_pihak||' ('||p_jenis||')',p_pengguna);
  end loop;
end;
$$;
notify pgrst, 'reload schema';
