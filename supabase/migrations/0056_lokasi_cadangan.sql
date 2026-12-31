-- Lokasi cadangan adalah alokasi di dalam akun fisik, bukan perpindahan uang.
alter table public.cadangan_mutasi
  add column if not exists akun_id uuid references public.akun_dana(id),
  add column if not exists pembelian_kelompok_id uuid;

-- Keterangan lokasi untuk mutasi lama atau mutasi dari alur lain yang belum
-- menyebut akun. Satu mutasi dapat disimpan di beberapa akun.
create table if not exists public.cadangan_lokasi (
  id uuid primary key default gen_random_uuid(),
  mutasi_id uuid not null references public.cadangan_mutasi(id),
  akun_id uuid not null references public.akun_dana(id),
  jumlah bigint not null check (jumlah > 0),
  created_at timestamptz not null default now(),
  created_by uuid references public.pengguna(id),
  unique (mutasi_id, akun_id)
);

create or replace function public.periksa_lokasi_cadangan()
returns trigger language plpgsql set search_path = public as $$
declare
  v_id uuid;
  v_jumlah bigint;
  v_akun uuid;
  v_terpasang bigint;
  v_ditutup timestamptz;
begin
  if tg_op = 'DELETE' then
    v_id := old.mutasi_id;
  else
    v_id := new.mutasi_id;
    if tg_op = 'UPDATE' and new.mutasi_id <> old.mutasi_id then
      raise exception 'Mutasi lokasi tidak dapat diganti';
    end if;
  end if;
  select m.jumlah, m.akun_id, s.ditutup_at into v_jumlah, v_akun, v_ditutup
    from public.cadangan_mutasi m join public.siklus s on s.id = m.siklus_id
    where m.id = v_id for update of m;
  if not found then raise exception 'Mutasi cadangan tidak ditemukan'; end if;
  if v_ditutup is not null then raise exception 'Siklus sudah ditutup'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if v_akun is not null then raise exception 'Mutasi sudah memiliki akun'; end if;
  select coalesce(sum(jumlah), 0) into v_terpasang from public.cadangan_lokasi
    where mutasi_id = v_id and id <> new.id;
  if v_terpasang + new.jumlah > v_jumlah then
    raise exception 'Jumlah lokasi melebihi mutasi cadangan';
  end if;
  return new;
end;
$$;

-- Periksa alokasi yang sudah dicatat sebelum pembelian memakai cadangan.
create or replace function public.periksa_pemakaian_cadangan(
  p_siklus uuid, p_akun uuid, p_jumlah bigint
) returns void language plpgsql set search_path = public as $$
declare
  v_saldo bigint;
  v_akun bigint;
  v_belum bigint;
begin
  if p_akun is null or p_jumlah is null or p_jumlah <= 0 then
    raise exception 'Akun dan nominal cadangan wajib diisi';
  end if;
  perform 1 from public.siklus where id = p_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  perform 1 from public.akun_dana where id = p_akun and aktif and deleted_at is null;
  if not found then raise exception 'Akun tidak tersedia'; end if;
  with lokasi as (
    select m.jenis, m.jumlah, m.akun_id,
      coalesce((select sum(l.jumlah) from public.cadangan_lokasi l where l.mutasi_id = m.id), 0) as terpasang
    from public.cadangan_mutasi m where m.siklus_id = p_siklus
  )
  select coalesce(sum(case when jenis = 'masuk' then jumlah else -jumlah end), 0),
    coalesce(sum(case when akun_id = p_akun then case when jenis = 'masuk' then jumlah else -jumlah end else 0 end), 0),
    coalesce(sum(case when akun_id is null then jumlah - terpasang else 0 end), 0)
    into v_saldo, v_akun, v_belum from lokasi;
  if v_belum > 0 then raise exception 'Lengkapi lokasi seluruh mutasi cadangan terlebih dahulu'; end if;
  select v_akun + coalesce(sum(case when m.jenis = 'masuk' then l.jumlah else -l.jumlah end), 0)
    into v_akun from public.cadangan_lokasi l join public.cadangan_mutasi m on m.id = l.mutasi_id
    where m.siklus_id = p_siklus and l.akun_id = p_akun;
  if p_jumlah > v_akun or p_jumlah > v_saldo then
    raise exception 'Cadangan pada akun terpilih tidak cukup';
  end if;
end;
$$;

-- Simpan nota dan seluruh dampak keuangannya dalam satu transaksi.
-- Perhitungan nominal tetap dilakukan oleh packages/core.
create or replace function public.simpan_nota_pembelian(
  p_pembelian jsonb,
  p_pembayaran jsonb,
  p_pengeluaran jsonb,
  p_cadangan jsonb,
  p_utang jsonb
) returns void
language plpgsql
as $$
declare
  v_bagian record;
begin
  for v_bagian in
    select siklus_id, akun_id, sum(jumlah)::bigint as jumlah
    from jsonb_populate_recordset(null::public.cadangan_mutasi, p_cadangan)
    where jenis = 'keluar'
    group by siklus_id, akun_id order by siklus_id, akun_id
  loop
    perform public.periksa_pemakaian_cadangan(v_bagian.siklus_id, v_bagian.akun_id, v_bagian.jumlah);
  end loop;
  insert into public.pembelian (
    id, siklus_id, tanggal, supplier, toko_id, produk_id, jumlah, satuan,
    harga_satuan, subtotal_barang, jumlah_kemasan, jenis_kemasan,
    isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar,
    total_isi, ongkir, kelompok_id, nomor_nota, sumber_dana, metode,
    akun_id, bukti_ref, created_by
  )
  select id, siklus_id, tanggal, supplier, toko_id, produk_id, jumlah, satuan,
    harga_satuan, subtotal_barang, jumlah_kemasan, jenis_kemasan,
    isi_per_kemasan, satuan_isi, harga_per_kemasan, harga_per_satuan_dasar,
    total_isi, ongkir, kelompok_id, nomor_nota, sumber_dana, metode,
    akun_id, bukti_ref, created_by
  from jsonb_populate_recordset(null::public.pembelian, p_pembelian);

  insert into public.pembelian_bayar (
    kelompok_id, siklus_id, tanggal, sumber_dana, metode, akun_id, jumlah, created_by
  )
  select kelompok_id, siklus_id, tanggal, sumber_dana, metode, akun_id, jumlah, created_by
  from jsonb_populate_recordset(null::public.pembelian_bayar, p_pembayaran);

  insert into public.pengeluaran (
    id, siklus_id, tanggal, kategori, barang_jasa, kegiatan, total,
    sumber_dana, akun_id, metode, status_anggaran, created_by
  )
  select id, siklus_id, tanggal, kategori, barang_jasa, kegiatan, total,
    sumber_dana, akun_id, metode, status_anggaran, created_by
  from jsonb_populate_recordset(null::public.pengeluaran, p_pengeluaran);

  insert into public.cadangan_mutasi (
    id, siklus_id, tanggal, jenis, jumlah, saldo_sesudah, keterangan, akun_id, pembelian_kelompok_id, created_by, created_at
  )
  select id, siklus_id, tanggal, jenis, jumlah, saldo_sesudah, keterangan, akun_id, pembelian_kelompok_id, created_by,
    clock_timestamp() + row_number() over () * interval '1 microsecond'
  from jsonb_populate_recordset(null::public.cadangan_mutasi, p_cadangan);

  -- Pembelian dari cadangan mengurangi akun fisik yang dipilih.
  insert into public.kas_keluar
    (id, siklus_id, tanggal, tujuan, referensi_id, jumlah, akun_id, keterangan, created_by)
  select gen_random_uuid(), siklus_id, tanggal, 'pembelian_cadangan', pembelian_kelompok_id,
    jumlah, akun_id, keterangan, created_by
  from jsonb_populate_recordset(null::public.cadangan_mutasi, p_cadangan)
  where jenis = 'keluar' and akun_id is not null;

  insert into public.utang (
    id, siklus_id, tanggal, pihak, jenis, barang_jasa, jumlah,
    referensi_tabel, referensi_id, created_by
  )
  select id, siklus_id, tanggal, pihak, jenis, barang_jasa, jumlah,
    referensi_tabel, referensi_id, created_by
  from jsonb_populate_recordset(null::public.utang, p_utang);
end;
$$;

notify pgrst, 'reload schema';
drop trigger if exists periksa_lokasi_cadangan_trg on public.cadangan_lokasi;
create trigger periksa_lokasi_cadangan_trg before insert or update or delete
  on public.cadangan_lokasi for each row execute function public.periksa_lokasi_cadangan();

alter table public.cadangan_lokasi enable row level security;
drop policy if exists pengelola_all on public.cadangan_lokasi;
create policy pengelola_all on public.cadangan_lokasi
  for all using (public.is_pengelola()) with check (public.is_pengelola());

-- Penarikan langsung dari Periode mencatat uang fisik dan cadangan bersama.
create or replace function public.catat_penarikan_cadangan(
  p_siklus uuid, p_akun uuid, p_jumlah bigint, p_tanggal date,
  p_periode uuid, p_keterangan text, p_pengguna uuid
) returns uuid language plpgsql set search_path = public as $$
declare
  v_id uuid := gen_random_uuid();
  v_saldo bigint;
  v_lokasi bigint;
  v_belum bigint;
begin
  if p_jumlah is null or p_jumlah <= 0 or p_akun is null then
    raise exception 'Akun dan nominal wajib diisi';
  end if;
  perform 1 from public.siklus where id = p_siklus and ditutup_at is null for update;
  if not found then raise exception 'Siklus tidak aktif'; end if;
  perform 1 from public.akun_dana where id = p_akun and aktif and deleted_at is null;
  if not found then raise exception 'Akun tidak tersedia'; end if;
  if p_periode is not null and not exists (
    select 1 from public.periode where id = p_periode and siklus_id = p_siklus
  ) then raise exception 'Periode tidak sesuai siklus'; end if;
  with lokasi as (
    select m.jenis, m.jumlah, m.akun_id,
      coalesce((select sum(l.jumlah) from public.cadangan_lokasi l where l.mutasi_id = m.id), 0) as terpasang
    from public.cadangan_mutasi m where m.siklus_id = p_siklus
  )
  select coalesce(sum(case when jenis = 'masuk' then jumlah else -jumlah end), 0),
    coalesce(sum(case when akun_id = p_akun then case when jenis = 'masuk' then jumlah else -jumlah end else 0 end), 0),
    coalesce(sum(case when akun_id is null then jumlah - terpasang else 0 end), 0)
    into v_saldo, v_lokasi, v_belum from lokasi;
  if v_belum > 0 then raise exception 'Lengkapi lokasi seluruh mutasi cadangan terlebih dahulu'; end if;
  -- Tambahkan bagian lokasi dari mutasi lama.
  select v_lokasi + coalesce(sum(case when m.jenis = 'masuk' then l.jumlah else -l.jumlah end), 0)
    into v_lokasi from public.cadangan_lokasi l
    join public.cadangan_mutasi m on m.id = l.mutasi_id
    where m.siklus_id = p_siklus and l.akun_id = p_akun;
  if p_jumlah > v_lokasi or p_jumlah > v_saldo then
    raise exception 'Cadangan pada akun terpilih tidak cukup';
  end if;
  insert into public.cadangan_mutasi
    (id, siklus_id, periode_id, tanggal, jenis, jumlah, saldo_sesudah, keterangan, akun_id, created_by)
  values (v_id, p_siklus, p_periode, p_tanggal, 'keluar', p_jumlah,
    v_saldo - p_jumlah, p_keterangan, p_akun, p_pengguna);
  insert into public.kas_keluar
    (id, siklus_id, tanggal, tujuan, referensi_id, jumlah, akun_id, keterangan, created_by)
  values (gen_random_uuid(), p_siklus, p_tanggal, 'pengeluaran_cadangan', v_id,
    p_jumlah, p_akun, p_keterangan, p_pengguna);
  return v_id;
end;
$$;

-- Transfer fisik dan perubahan lokasi cadangan dicatat bersama.
create or replace function public.pindah_cadangan_antar_akun(
  p_siklus uuid, p_dari uuid, p_ke uuid, p_jumlah bigint,
  p_tanggal date, p_pengguna uuid, p_catatan text
) returns uuid language plpgsql set search_path = public as $$
declare
  v_ref uuid;
  v_saldo bigint;
begin
  if p_dari = p_ke or p_ke is null then raise exception 'Pilih dua akun berbeda'; end if;
  perform public.periksa_pemakaian_cadangan(p_siklus, p_dari, p_jumlah);
  select coalesce(sum(case when jenis = 'masuk' then jumlah else -jumlah end), 0)
    into v_saldo from public.cadangan_mutasi where siklus_id = p_siklus;
  v_ref := public.catat_transfer_antar_akun(
    p_dari, p_ke, p_jumlah, p_siklus, p_tanggal, p_pengguna, p_catatan, 0);
  insert into public.cadangan_mutasi
    (id, siklus_id, tanggal, jenis, jumlah, saldo_sesudah, akun_id, keterangan, created_by, created_at)
  values (gen_random_uuid(), p_siklus, p_tanggal, 'keluar', p_jumlah, v_saldo - p_jumlah,
    p_dari, 'Pindah cadangan ke akun lain', p_pengguna, clock_timestamp());
  insert into public.cadangan_mutasi
    (id, siklus_id, tanggal, jenis, jumlah, saldo_sesudah, akun_id, keterangan, created_by, created_at)
  values (gen_random_uuid(), p_siklus, p_tanggal, 'masuk', p_jumlah, v_saldo,
    p_ke, 'Penerimaan pindahan cadangan', p_pengguna, clock_timestamp());
  return v_ref;
end;
$$;

notify pgrst, 'reload schema';
