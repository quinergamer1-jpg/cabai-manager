-- RESET TOTAL DATA UJI APLIKASI (bukan migrasi schema)
-- Mengosongkan seluruh tabel data di schema public, tetapi mempertahankan:
--   - public.pengguna (profil agar akun login pengelola tetap dikenali)
--   - public.kontrol_dana_siklus (baris kontrol false untuk migrasi 0078)
-- Supabase Auth, schema/functions/RLS, dan riwayat migrasi tidak disentuh.
-- Jalankan hanya pada proyek uji yang seluruh datanya memang boleh dihapus.

begin;

do $$
declare
  v_aktif boolean;
  v_tabel text;
begin
  if to_regclass('public.kontrol_dana_siklus') is null then
    raise exception 'Tabel kontrol saldo tidak ditemukan; reset dibatalkan';
  end if;

  select aktif into v_aktif
  from public.kontrol_dana_siklus
  where id = true;

  if v_aktif is distinct from false then
    raise exception 'Kontrol saldo harus ada dan masih nonaktif; reset dibatalkan';
  end if;

  select string_agg(format('%I.%I', schemaname, tablename), ', ' order by tablename)
    into v_tabel
  from pg_tables
  where schemaname = 'public'
    and tablename not in ('pengguna', 'kontrol_dana_siklus');

  if v_tabel is not null then
    execute 'truncate table ' || v_tabel || ' restart identity cascade';
  end if;
end;
$$;

commit;

-- Verifikasi: seharusnya tidak ada lagi arus fisik tanpa akun.
select asal, id, siklus_id, jumlah
from public.arus_fisik_siklus
where akun_id is null and jumlah <> 0;
