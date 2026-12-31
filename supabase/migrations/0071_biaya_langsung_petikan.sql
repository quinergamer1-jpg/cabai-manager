-- Kaitkan biaya operasional panen dengan catatan panen asal.
-- Pembelian bahan tetap persediaan; biaya pupuk/obat baru dihitung saat dipakai.
alter table public.pengeluaran
  add column if not exists petikan_id uuid references public.petikan(id);

create index if not exists pengeluaran_petikan_idx
  on public.pengeluaran(petikan_id) where petikan_id is not null;

create or replace function public.simpan_pengeluaran_akun(p_baris jsonb)
returns void language plpgsql set search_path=public as $$
declare
  b jsonb;
  v_id uuid;
  v_siklus uuid;
  v_akun uuid;
  v_jumlah bigint;
  v_petikan uuid;
begin
  if not public.is_pengelola() then raise exception 'Akses pengelola diperlukan'; end if;
  if jsonb_typeof(p_baris)<>'array' then raise exception 'Daftar pengeluaran tidak valid'; end if;
  for b in select value from jsonb_array_elements(p_baris) loop
    v_id := (b->>'id')::uuid;
    v_siklus := (b->>'siklus_id')::uuid;
    v_akun := (b->>'akun_id')::uuid;
    v_jumlah := (b->>'total')::bigint;
    v_petikan := nullif(b->>'petikan_id','')::uuid;
    if v_akun is null or coalesce(v_jumlah,0)<=0 or b->>'sumber_dana' not in ('kas','cadangan') then
      raise exception 'Akun dan nominal wajib diisi';
    end if;
    if v_petikan is not null and not exists(
      select 1 from public.petikan where id=v_petikan and siklus_id=v_siklus
    ) then raise exception 'Petikan biaya tidak cocok dengan siklus'; end if;
    insert into public.pengeluaran(id,siklus_id,tanggal,kategori,barang_jasa,kegiatan,total,
      sumber_dana,akun_id,metode,status_anggaran,created_by,petikan_id)
    values(v_id,v_siklus,(b->>'tanggal')::date,b->>'kategori',b->>'barang_jasa',b->>'kegiatan',v_jumlah,
      b->>'sumber_dana',v_akun,b->>'metode',b->>'status_anggaran',(b->>'created_by')::uuid,v_petikan);
    if b->>'sumber_dana'='cadangan' then
      perform public.catat_bayar_cadangan(v_siklus,v_akun,v_jumlah,(b->>'tanggal')::date,
        'pengeluaran_cadangan',v_id,b->>'barang_jasa',(b->>'created_by')::uuid);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
