-- Simpan biaya per akun beserta pemakaian cadangannya dalam satu transaksi.
create or replace function public.simpan_pengeluaran_akun(p_baris jsonb)
returns void language plpgsql set search_path=public as $$
declare b jsonb; v_id uuid; v_siklus uuid; v_akun uuid; v_jumlah bigint;
begin
  for b in select value from jsonb_array_elements(p_baris) loop
    v_id := (b->>'id')::uuid; v_siklus := (b->>'siklus_id')::uuid;
    v_akun := (b->>'akun_id')::uuid; v_jumlah := (b->>'total')::bigint;
    if v_akun is null or coalesce(v_jumlah,0)<=0 or b->>'sumber_dana' not in ('kas','cadangan') then
      raise exception 'Akun dan nominal wajib diisi';
    end if;
    insert into public.pengeluaran(id,siklus_id,tanggal,kategori,barang_jasa,kegiatan,total,
      sumber_dana,akun_id,metode,status_anggaran,created_by)
    values(v_id,v_siklus,(b->>'tanggal')::date,b->>'kategori',b->>'barang_jasa',b->>'kegiatan',v_jumlah,
      b->>'sumber_dana',v_akun,b->>'metode',b->>'status_anggaran',(b->>'created_by')::uuid);
    if b->>'sumber_dana'='cadangan' then
      perform public.catat_bayar_cadangan(v_siklus,v_akun,v_jumlah,(b->>'tanggal')::date,
        'pengeluaran_cadangan',v_id,b->>'barang_jasa',(b->>'created_by')::uuid);
    end if;
  end loop;
end;
$$;
notify pgrst, 'reload schema';
