-- Koreksi absensi hanya melalui pembalik dan baris pengganti dalam satu transaksi.
alter table public.absensi
  add column if not exists koreksi_untuk_id uuid references public.absensi(id),
  add column if not exists dibatalkan_at timestamptz,
  add column if not exists alasan_koreksi text,
  add column if not exists upah_asal bigint;

create unique index if not exists absensi_satu_pembalik
  on public.absensi(koreksi_untuk_id) where koreksi_untuk_id is not null;

create or replace function public.koreksi_absensi_terpadu(
  p_absensi_id uuid,
  p_pengganti jsonb
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  asal public.absensi%rowtype;
  v_pengganti uuid := gen_random_uuid();
  v_pengguna uuid;
  v_tanggal date;
  v_upah bigint;
  v_hari numeric;
  v_kegiatan text;
  v_jenis_kegiatan text;
  v_siklus_tertutup boolean := false;
  v_alasan text;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_pengganti)<>'object' then raise exception 'Data pengganti tidak valid'; end if;
  select * into asal from public.absensi where id=p_absensi_id for update;
  if not found then raise exception 'Catatan absensi tidak ditemukan'; end if;
  if asal.dibatalkan_at is not null or asal.koreksi_untuk_id is not null then
    raise exception 'Catatan ini sudah merupakan pembalik atau sudah dikoreksi';
  end if;
  if asal.status_bayar='lunas' or coalesce(asal.terbayar,0)>0 or asal.slip_pembayaran_id is not null then
    raise exception 'Catatan terkait pembayaran tidak dapat dikoreksi langsung';
  end if;
  v_tanggal := nullif(p_pengganti->>'tanggal','')::date;
  v_upah := nullif(p_pengganti->>'upah','')::bigint;
  v_hari := nullif(p_pengganti->>'jumlah_hari','')::numeric;
  v_kegiatan := nullif(trim(p_pengganti->>'kegiatan'),'');
  v_jenis_kegiatan := coalesce(nullif(trim(p_pengganti->>'jenis_kegiatan'),''),asal.jenis_kegiatan);
  v_alasan := nullif(trim(p_pengganti->>'alasan'),'');
  if v_alasan is null then raise exception 'Alasan koreksi wajib diisi'; end if;
  if v_tanggal is null or v_upah is null or v_upah<0 or v_hari is null or v_hari<=0 then
    raise exception 'Tanggal, hari kerja, dan nominal pengganti wajib valid';
  end if;
  if asal.siklus_id is not null then
    select ditutup_at is not null into v_siklus_tertutup from public.siklus where id=asal.siklus_id for update;
    if not found or v_siklus_tertutup then raise exception 'Siklus ditutup; koreksi absensi ditolak'; end if;
  end if;
  v_pengguna := (select id from public.pengguna where auth_id=auth.uid() and aktif order by id limit 1);

  -- Entri pembalik: mempertahankan nilai asal tetapi membatalkan saldo upahnya.
  insert into public.absensi(
    id,pekerja_id,siklus_id,petak_id,tanggal,kegiatan,jumlah_hari,upah,terbayar,
    upah_asal,
    status_bayar,created_by,jenis_kegiatan,koreksi_untuk_id,dibatalkan_at,alasan_koreksi
  ) values(
    gen_random_uuid(),asal.pekerja_id,asal.siklus_id,asal.petak_id,asal.tanggal,
    'PEMBALIK: '||coalesce(asal.kegiatan,''),asal.jumlah_hari,0,0,asal.upah,'lunas',v_pengguna,asal.jenis_kegiatan,
    asal.id,now(),v_alasan
  );
  update public.absensi set
    dibatalkan_at=now(), alasan_koreksi=v_alasan
  where id=asal.id;
  insert into public.absensi(
    id,pekerja_id,siklus_id,petak_id,tanggal,kegiatan,jumlah_hari,upah,terbayar,
    status_bayar,created_by,jenis_kegiatan
  ) values(
    v_pengganti,asal.pekerja_id,asal.siklus_id,asal.petak_id,v_tanggal,v_kegiatan,
    v_hari,v_upah,0,'belum',v_pengguna,v_jenis_kegiatan
  );
  return v_pengganti;
end;
$$;

create or replace function public.tolak_edit_langsung_absensi()
returns trigger language plpgsql set search_path=public as $$
begin
  if (old.tanggal,old.kegiatan,old.jumlah_hari,old.upah,old.pekerja_id,old.siklus_id,old.petak_id)
     is distinct from
     (new.tanggal,new.kegiatan,new.jumlah_hari,new.upah,new.pekerja_id,new.siklus_id,new.petak_id)
     then
    raise exception 'Ledger absensi hanya dapat dikoreksi dengan koreksi_absensi_terpadu';
  end if;
  return new;
end;
$$;
drop trigger if exists absensi_lindungi_ledger on public.absensi;
create trigger absensi_lindungi_ledger before update on public.absensi
for each row execute function public.tolak_edit_langsung_absensi();

-- Riwayat dan rekap aktif mengecualikan catatan yang sudah dibalik.
create or replace view public.v_absensi_aktif with (security_invoker=true) as
select a.* from public.absensi a where a.dibatalkan_at is null;

notify pgrst, 'reload schema';
