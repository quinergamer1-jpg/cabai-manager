-- Verifikasi objek utama dari migrasi Supabase 0001–0064.
-- Jalankan di SQL Editor. Baris ok=false menunjukkan objek yang perlu diperiksa.
select migrasi, deskripsi, ok from (
  select '0001' as migrasi, 'tabel pengguna' as deskripsi, (to_regclass('public.pengguna') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel chat_telegram' as deskripsi, (to_regclass('public.chat_telegram') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel audit_log' as deskripsi, (to_regclass('public.audit_log') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel siklus' as deskripsi, (to_regclass('public.siklus') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel investor' as deskripsi, (to_regclass('public.investor') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel janji_setor' as deskripsi, (to_regclass('public.janji_setor') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel setoran' as deskripsi, (to_regclass('public.setoran') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel produk' as deskripsi, (to_regclass('public.produk') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel pembelian' as deskripsi, (to_regclass('public.pembelian') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel petak' as deskripsi, (to_regclass('public.petak') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel aplikasi' as deskripsi, (to_regclass('public.aplikasi') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel pengamatan' as deskripsi, (to_regclass('public.pengamatan') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel petikan' as deskripsi, (to_regclass('public.petikan') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel penjualan_piutang' as deskripsi, (to_regclass('public.penjualan_piutang') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel pekerja' as deskripsi, (to_regclass('public.pekerja') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel absensi' as deskripsi, (to_regclass('public.absensi') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel periode' as deskripsi, (to_regclass('public.periode') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel periode_bagian' as deskripsi, (to_regclass('public.periode_bagian') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel pengeluaran' as deskripsi, (to_regclass('public.pengeluaran') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel cadangan_mutasi' as deskripsi, (to_regclass('public.cadangan_mutasi') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel talangan' as deskripsi, (to_regclass('public.talangan') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel talangan_pelunasan' as deskripsi, (to_regclass('public.talangan_pelunasan') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel penghentian' as deskripsi, (to_regclass('public.penghentian') is not null) as ok
  union all
  select '0001' as migrasi, 'tabel gagal_total_catatan' as deskripsi, (to_regclass('public.gagal_total_catatan') is not null) as ok
  union all
  select '0001' as migrasi, 'constraint chat_investor_fk' as deskripsi, (exists(select 1 from pg_constraint where conname='chat_investor_fk')) as ok
  union all
  select '0001' as migrasi, 'constraint petikan_periode_fk' as deskripsi, (exists(select 1 from pg_constraint where conname='petikan_periode_fk')) as ok
  union all
  select '0001' as migrasi, 'function tolak_ubah_ledger' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='tolak_ubah_ledger')) as ok
  union all
  select '0001' as migrasi, 'function tolak_siklus_ditutup' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='tolak_siklus_ditutup')) as ok
  union all
  select '0001' as migrasi, 'function is_pengelola' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='is_pengelola')) as ok
  union all
  select '0001' as migrasi, 'function is_karyawan' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='is_karyawan')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada siklus' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='siklus' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada investor' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='investor' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada janji_setor' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='janji_setor' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada setoran' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='setoran' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada pembelian' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pembelian' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada produk' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='produk' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada petikan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='petikan' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada penjualan_piutang' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penjualan_piutang' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada periode' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='periode' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada periode_bagian' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='periode_bagian' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada pengeluaran' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pengeluaran' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada cadangan_mutasi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='cadangan_mutasi' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada talangan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='talangan' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada talangan_pelunasan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='talangan_pelunasan' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada penghentian' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penghentian' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada gagal_total_catatan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='gagal_total_catatan' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada pekerja' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pekerja' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada petak' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='petak' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada pengguna' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pengguna' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_all pada chat_telegram' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='chat_telegram' and policyname='pengelola_all')) as ok
  union all
  select '0001' as migrasi, 'policy pengelola_read_audit pada audit_log' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='audit_log' and policyname='pengelola_read_audit')) as ok
  union all
  select '0001' as migrasi, 'policy karyawan_aplikasi pada aplikasi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='aplikasi' and policyname='karyawan_aplikasi')) as ok
  union all
  select '0001' as migrasi, 'policy karyawan_pengamatan pada pengamatan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pengamatan' and policyname='karyawan_pengamatan')) as ok
  union all
  select '0001' as migrasi, 'policy karyawan_absensi pada absensi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='absensi' and policyname='karyawan_absensi')) as ok
  union all
  select '0003' as migrasi, 'tabel pengingat_log' as deskripsi, (to_regclass('public.pengingat_log') is not null) as ok
  union all
  select '0003' as migrasi, 'policy pengelola_all pada pengingat_log' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pengingat_log' and policyname='pengelola_all')) as ok
  union all
  select '0004' as migrasi, 'kolom petikan.petak_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petikan' and column_name='petak_id')) as ok
  union all
  select '0004' as migrasi, 'kolom aplikasi.pekerja_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='aplikasi' and column_name='pekerja_id')) as ok
  union all
  select '0004' as migrasi, 'kolom absensi.siklus_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='siklus_id')) as ok
  union all
  select '0004' as migrasi, 'kolom absensi.petak_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='petak_id')) as ok
  union all
  select '0004' as migrasi, 'kolom absensi.aplikasi_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='aplikasi_id')) as ok
  union all
  select '0004' as migrasi, 'kolom absensi.petikan_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='petikan_id')) as ok
  union all
  select '0004' as migrasi, 'kolom absensi.kg_pekerja' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='kg_pekerja')) as ok
  union all
  select '0004' as migrasi, 'kolom absensi.jenis_kegiatan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='jenis_kegiatan')) as ok
  union all
  select '0004' as migrasi, 'index idx_petikan_petak' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_petikan_petak')) as ok
  union all
  select '0004' as migrasi, 'index idx_aplikasi_pekerja' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_aplikasi_pekerja')) as ok
  union all
  select '0004' as migrasi, 'index idx_absensi_siklus' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_absensi_siklus')) as ok
  union all
  select '0004' as migrasi, 'index idx_absensi_petak' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_absensi_petak')) as ok
  union all
  select '0004' as migrasi, 'index idx_absensi_aplikasi' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_absensi_aplikasi')) as ok
  union all
  select '0004' as migrasi, 'index idx_absensi_petikan' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_absensi_petikan')) as ok
  union all
  select '0005' as migrasi, 'kolom siklus.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom investor.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='investor' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom janji_setor.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='janji_setor' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom produk.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom petak.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petak' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pekerja.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pekerja' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom penjualan_piutang.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penjualan_piutang' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom periode.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom periode_bagian.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode_bagian' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom cadangan_mutasi.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='cadangan_mutasi' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom talangan.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom talangan_pelunasan.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan_pelunasan' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom gagal_total_catatan.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='gagal_total_catatan' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pengingat_log.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengingat_log' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pengguna.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengguna' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom chat_telegram.created_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='chat_telegram' and column_name='created_by')) as ok
  union all
  select '0005' as migrasi, 'kolom siklus.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom investor.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='investor' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom produk.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom petak.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petak' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pekerja.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pekerja' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom absensi.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom penjualan_piutang.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penjualan_piutang' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom periode.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom periode_bagian.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode_bagian' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom talangan.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom talangan_pelunasan.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan_pelunasan' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom cadangan_mutasi.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='cadangan_mutasi' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom penghentian.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penghentian' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom gagal_total_catatan.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='gagal_total_catatan' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pengingat_log.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengingat_log' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pengguna.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengguna' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom chat_telegram.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='chat_telegram' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom janji_setor.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='janji_setor' and column_name='updated_by')) as ok
  union all
  select '0005' as migrasi, 'kolom petak.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petak' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom pekerja.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pekerja' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom absensi.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom penjualan_piutang.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penjualan_piutang' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom periode_bagian.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode_bagian' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom talangan.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom talangan_pelunasan.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan_pelunasan' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom penghentian.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penghentian' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom gagal_total_catatan.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='gagal_total_catatan' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom pengingat_log.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengingat_log' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom janji_setor.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='janji_setor' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom cadangan_mutasi.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='cadangan_mutasi' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom periode.updated_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode' and column_name='updated_at')) as ok
  union all
  select '0005' as migrasi, 'kolom produk.deleted_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='deleted_by')) as ok
  union all
  select '0005' as migrasi, 'kolom investor.deleted_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='investor' and column_name='deleted_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pekerja.deleted_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pekerja' and column_name='deleted_by')) as ok
  union all
  select '0005' as migrasi, 'kolom pengingat_log.deleted_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengingat_log' and column_name='deleted_by')) as ok
  union all
  select '0005' as migrasi, 'function current_pengguna_id' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='current_pengguna_id')) as ok
  union all
  select '0005' as migrasi, 'function audit_perubahan' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='audit_perubahan')) as ok
  union all
  select '0005' as migrasi, 'function sentuh_updated_at' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='sentuh_updated_at')) as ok
  union all
  select '0005' as migrasi, 'function isi_created_by' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='isi_created_by')) as ok
  union all
  select '0005' as migrasi, 'function isi_deleted_by' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='isi_deleted_by')) as ok
  union all
  select '0006' as migrasi, 'constraint audit_log_aksi_check' as deskripsi, (exists(select 1 from pg_constraint where conname='audit_log_aksi_check')) as ok
  union all
  select '0006' as migrasi, 'policy pengelola_insert_audit pada audit_log' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='audit_log' and policyname='pengelola_insert_audit')) as ok
  union all
  select '0007' as migrasi, 'tabel slip_pembayaran' as deskripsi, (to_regclass('public.slip_pembayaran') is not null) as ok
  union all
  select '0007' as migrasi, 'kolom absensi.slip_pembayaran_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='slip_pembayaran_id')) as ok
  union all
  select '0007' as migrasi, 'kolom absensi.dibayar_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='dibayar_at')) as ok
  union all
  select '0007' as migrasi, 'constraint absensi_slip_pembayaran_fk' as deskripsi, (exists(select 1 from pg_constraint where conname='absensi_slip_pembayaran_fk')) as ok
  union all
  select '0007' as migrasi, 'function publik_slip_by_token' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='publik_slip_by_token')) as ok
  union all
  select '0007' as migrasi, 'function publik_ttd_slip' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='publik_ttd_slip')) as ok
  union all
  select '0007' as migrasi, 'index slip_pembayaran_pekerja_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='slip_pembayaran_pekerja_idx')) as ok
  union all
  select '0007' as migrasi, 'index slip_pembayaran_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='slip_pembayaran_siklus_idx')) as ok
  union all
  select '0007' as migrasi, 'index absensi_slip_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='absensi_slip_idx')) as ok
  union all
  select '0007' as migrasi, 'policy pengelola_all pada slip_pembayaran' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='slip_pembayaran' and policyname='pengelola_all')) as ok
  union all
  select '0008' as migrasi, 'tabel penjualan_piutang_pelunasan' as deskripsi, (to_regclass('public.penjualan_piutang_pelunasan') is not null) as ok
  union all
  select '0008' as migrasi, 'tabel kas_masuk' as deskripsi, (to_regclass('public.kas_masuk') is not null) as ok
  union all
  select '0008' as migrasi, 'kolom penjualan_piutang.siklus_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penjualan_piutang' and column_name='siklus_id')) as ok
  union all
  select '0008' as migrasi, 'kolom penjualan_piutang.metode_bayar' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penjualan_piutang' and column_name='metode_bayar')) as ok
  union all
  select '0008' as migrasi, 'index piutang_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='piutang_siklus_idx')) as ok
  union all
  select '0008' as migrasi, 'index piutang_jatuh_tempo_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='piutang_jatuh_tempo_idx')) as ok
  union all
  select '0008' as migrasi, 'index piutang_pelunasan_piutang_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='piutang_pelunasan_piutang_idx')) as ok
  union all
  select '0008' as migrasi, 'index kas_masuk_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kas_masuk_siklus_idx')) as ok
  union all
  select '0008' as migrasi, 'index kas_masuk_tanggal_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kas_masuk_tanggal_idx')) as ok
  union all
  select '0009' as migrasi, 'tabel akun_dana' as deskripsi, (to_regclass('public.akun_dana') is not null) as ok
  union all
  select '0009' as migrasi, 'kolom kas_masuk.akun_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='kas_masuk' and column_name='akun_id')) as ok
  union all
  select '0009' as migrasi, 'kolom pengeluaran.akun_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengeluaran' and column_name='akun_id')) as ok
  union all
  select '0009' as migrasi, 'function akun_dana_default_untuk' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='akun_dana_default_untuk')) as ok
  union all
  select '0009' as migrasi, 'function isi_akun_default' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='isi_akun_default')) as ok
  union all
  select '0009' as migrasi, 'index kas_masuk_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kas_masuk_akun_idx')) as ok
  union all
  select '0009' as migrasi, 'index pengeluaran_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pengeluaran_akun_idx')) as ok
  union all
  select '0009' as migrasi, 'policy pengelola_all pada akun_dana' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='akun_dana' and policyname='pengelola_all')) as ok
  union all
  select '0010' as migrasi, 'tabel kas_keluar' as deskripsi, (to_regclass('public.kas_keluar') is not null) as ok
  union all
  select '0010' as migrasi, 'kolom setoran.akun_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='setoran' and column_name='akun_id')) as ok
  union all
  select '0010' as migrasi, 'kolom pembelian.akun_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='akun_id')) as ok
  union all
  select '0010' as migrasi, 'kolom pembelian.metode' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='metode')) as ok
  union all
  select '0010' as migrasi, 'kolom talangan.akun_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan' and column_name='akun_id')) as ok
  union all
  select '0010' as migrasi, 'kolom talangan.metode' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan' and column_name='metode')) as ok
  union all
  select '0010' as migrasi, 'kolom pengeluaran.metode' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengeluaran' and column_name='metode')) as ok
  union all
  select '0010' as migrasi, 'function isi_akun_default' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='isi_akun_default')) as ok
  union all
  select '0010' as migrasi, 'function isi_akun_default_umum' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='isi_akun_default_umum')) as ok
  union all
  select '0010' as migrasi, 'index setoran_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='setoran_akun_idx')) as ok
  union all
  select '0010' as migrasi, 'index pembelian_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_akun_idx')) as ok
  union all
  select '0010' as migrasi, 'index talangan_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='talangan_akun_idx')) as ok
  union all
  select '0010' as migrasi, 'index kas_keluar_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kas_keluar_siklus_idx')) as ok
  union all
  select '0010' as migrasi, 'index kas_keluar_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kas_keluar_akun_idx')) as ok
  union all
  select '0010' as migrasi, 'policy pengelola_all pada kas_keluar' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='kas_keluar' and policyname='pengelola_all')) as ok
  union all
  select '0011' as migrasi, 'kolom investor.no_hp' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='investor' and column_name='no_hp')) as ok
  union all
  select '0011' as migrasi, 'kolom pekerja.no_hp' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pekerja' and column_name='no_hp')) as ok
  union all
  select '0012' as migrasi, 'kolom siklus.jadwal_kocor_hari' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='jadwal_kocor_hari')) as ok
  union all
  select '0012' as migrasi, 'kolom siklus.jadwal_semprot_darurat_hari' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='jadwal_semprot_darurat_hari')) as ok
  union all
  select '0012' as migrasi, 'kolom siklus.jadwal_semprot_nutrisi_hari' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='jadwal_semprot_nutrisi_hari')) as ok
  union all
  select '0012' as migrasi, 'kolom siklus.jadwal_pupuk_susulan_hari' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='jadwal_pupuk_susulan_hari')) as ok
  union all
  select '0013' as migrasi, 'cron job laporan-mingguan-senin-1900-wib' as deskripsi, (exists(select 1 from cron.job where jobname='laporan-mingguan-senin-1900-wib')) as ok
  union all
  select '0014' as migrasi, 'kolom chat_telegram.siklus_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='chat_telegram' and column_name='siklus_id')) as ok
  union all
  select '0014' as migrasi, 'index chat_telegram_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='chat_telegram_siklus_idx')) as ok
  union all
  select '0015' as migrasi, 'kolom pengamatan.jumlah_mati' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengamatan' and column_name='jumlah_mati')) as ok
  union all
  select '0015' as migrasi, 'constraint pengamatan_jumlah_mati_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pengamatan_jumlah_mati_check')) as ok
  union all
  select '0016' as migrasi, 'kolom absensi.terbayar' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='terbayar')) as ok
  union all
  select '0016' as migrasi, 'constraint absensi_terbayar_check' as deskripsi, (exists(select 1 from pg_constraint where conname='absensi_terbayar_check')) as ok
  union all
  select '0017' as migrasi, 'tabel pembelian_bayar' as deskripsi, (to_regclass('public.pembelian_bayar') is not null) as ok
  union all
  select '0017' as migrasi, 'constraint pembelian_sumber_dana_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_sumber_dana_check')) as ok
  union all
  select '0017' as migrasi, 'kolom pembelian.kelompok_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='kelompok_id')) as ok
  union all
  select '0017' as migrasi, 'index pembelian_kelompok_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_kelompok_idx')) as ok
  union all
  select '0017' as migrasi, 'index pembelian_bayar_kelompok_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_bayar_kelompok_idx')) as ok
  union all
  select '0017' as migrasi, 'index pembelian_bayar_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_bayar_akun_idx')) as ok
  union all
  select '0017' as migrasi, 'policy pengelola_all pada pembelian_bayar' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pembelian_bayar' and policyname='pengelola_all')) as ok
  union all
  select '0018' as migrasi, 'kolom siklus.stok_akhir_keputusan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='stok_akhir_keputusan')) as ok
  union all
  select '0018' as migrasi, 'kolom siklus.stok_akhir_estimasi' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='stok_akhir_estimasi')) as ok
  union all
  select '0018' as migrasi, 'kolom siklus.stok_akhir_nilai' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='stok_akhir_nilai')) as ok
  union all
  select '0018' as migrasi, 'kolom siklus.stok_akhir_harga_jual' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='stok_akhir_harga_jual')) as ok
  union all
  select '0019' as migrasi, 'tabel penutupan' as deskripsi, (to_regclass('public.penutupan') is not null) as ok
  union all
  select '0019' as migrasi, 'tabel penutupan_porsi' as deskripsi, (to_regclass('public.penutupan_porsi') is not null) as ok
  union all
  select '0019' as migrasi, 'policy penutupan_baca pada penutupan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penutupan' and policyname='penutupan_baca')) as ok
  union all
  select '0019' as migrasi, 'policy penutupan_tulis pada penutupan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penutupan' and policyname='penutupan_tulis')) as ok
  union all
  select '0019' as migrasi, 'policy penutupan_porsi_baca pada penutupan_porsi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penutupan_porsi' and policyname='penutupan_porsi_baca')) as ok
  union all
  select '0019' as migrasi, 'policy penutupan_porsi_tulis pada penutupan_porsi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penutupan_porsi' and policyname='penutupan_porsi_tulis')) as ok
  union all
  select '0020' as migrasi, 'kolom penutupan_porsi.hak_modal' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penutupan_porsi' and column_name='hak_modal')) as ok
  union all
  select '0020' as migrasi, 'kolom penutupan_porsi.hak_laba' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penutupan_porsi' and column_name='hak_laba')) as ok
  union all
  select '0020' as migrasi, 'kolom penutupan_porsi.modal_terbayar' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penutupan_porsi' and column_name='modal_terbayar')) as ok
  union all
  select '0020' as migrasi, 'kolom penutupan_porsi.laba_terbayar' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penutupan_porsi' and column_name='laba_terbayar')) as ok
  union all
  select '0020' as migrasi, 'policy penutupan_porsi_update pada penutupan_porsi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penutupan_porsi' and policyname='penutupan_porsi_update')) as ok
  union all
  select '0021' as migrasi, 'tabel utang' as deskripsi, (to_regclass('public.utang') is not null) as ok
  union all
  select '0021' as migrasi, 'tabel utang_pelunasan' as deskripsi, (to_regclass('public.utang_pelunasan') is not null) as ok
  union all
  select '0021' as migrasi, 'constraint pembelian_sumber_dana_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_sumber_dana_check')) as ok
  union all
  select '0021' as migrasi, 'constraint pembelian_bayar_sumber_dana_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_bayar_sumber_dana_check')) as ok
  union all
  select '0021' as migrasi, 'index utang_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='utang_siklus_idx')) as ok
  union all
  select '0021' as migrasi, 'index utang_status_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='utang_status_idx')) as ok
  union all
  select '0021' as migrasi, 'index utang_pelunasan_utang_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='utang_pelunasan_utang_idx')) as ok
  union all
  select '0021' as migrasi, 'index utang_pelunasan_akun_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='utang_pelunasan_akun_idx')) as ok
  union all
  select '0021' as migrasi, 'policy pengelola_all pada utang' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='utang' and policyname='pengelola_all')) as ok
  union all
  select '0021' as migrasi, 'policy pengelola_all pada utang_pelunasan' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='utang_pelunasan' and policyname='pengelola_all')) as ok
  union all
  select '0022' as migrasi, 'tabel kuitansi' as deskripsi, (to_regclass('public.kuitansi') is not null) as ok
  union all
  select '0022' as migrasi, 'kolom petikan.dilaporkan_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petikan' and column_name='dilaporkan_at')) as ok
  union all
  select '0022' as migrasi, 'kolom talangan.dilaporkan_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='talangan' and column_name='dilaporkan_at')) as ok
  union all
  select '0022' as migrasi, 'kolom cadangan_mutasi.dilaporkan_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='cadangan_mutasi' and column_name='dilaporkan_at')) as ok
  union all
  select '0022' as migrasi, 'kolom penutupan.dilaporkan_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penutupan' and column_name='dilaporkan_at')) as ok
  union all
  select '0022' as migrasi, 'kolom gagal_total_catatan.dilaporkan_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='gagal_total_catatan' and column_name='dilaporkan_at')) as ok
  union all
  select '0022' as migrasi, 'function terbitkan_kuitansi' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='terbitkan_kuitansi')) as ok
  union all
  select '0022' as migrasi, 'function trg_kuitansi_penutupan_porsi' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='trg_kuitansi_penutupan_porsi')) as ok
  union all
  select '0022' as migrasi, 'index kuitansi_investor_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kuitansi_investor_idx')) as ok
  union all
  select '0022' as migrasi, 'index kuitansi_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kuitansi_siklus_idx')) as ok
  union all
  select '0022' as migrasi, 'policy pengelola_all pada kuitansi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='kuitansi' and policyname='pengelola_all')) as ok
  union all
  select '0022' as migrasi, 'cron job laporan-kejadian-investor' as deskripsi, (exists(select 1 from cron.job where jobname='laporan-kejadian-investor')) as ok
  union all
  select '0022' as migrasi, 'cron job peringatan-investor-harian' as deskripsi, (exists(select 1 from cron.job where jobname='peringatan-investor-harian')) as ok
  union all
  select '0022' as migrasi, 'kolom petak.jumlah_tanaman' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petak' and column_name='jumlah_tanaman')) as ok
  union all
  select '0022' as migrasi, 'kolom petak.lokasi_maps' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petak' and column_name='lokasi_maps')) as ok
  union all
  select '0023' as migrasi, 'tabel pembayaran_investor' as deskripsi, (to_regclass('public.pembayaran_investor') is not null) as ok
  union all
  select '0023' as migrasi, 'function trg_kuitansi_pembayaran_investor' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='trg_kuitansi_pembayaran_investor')) as ok
  union all
  select '0023' as migrasi, 'function trg_hapus_kuitansi_pembayaran' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='trg_hapus_kuitansi_pembayaran')) as ok
  union all
  select '0023' as migrasi, 'index pembayaran_investor_investor_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembayaran_investor_investor_idx')) as ok
  union all
  select '0023' as migrasi, 'index pembayaran_investor_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembayaran_investor_siklus_idx')) as ok
  union all
  select '0023' as migrasi, 'policy pengelola_all pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pembayaran_investor' and policyname='pengelola_all')) as ok
  union all
  select '0023' as migrasi, 'kolom siklus.is_default' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='is_default')) as ok
  union all
  select '0023' as migrasi, 'kolom produk.stok_min' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='stok_min')) as ok
  union all
  select '0024' as migrasi, 'kolom akun_dana.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='akun_dana' and column_name='updated_by')) as ok
  union all
  select '0025' as migrasi, 'constraint siklus_persen_minimum_dana_check' as deskripsi, (exists(select 1 from pg_constraint where conname='siklus_persen_minimum_dana_check')) as ok
  union all
  select '0026' as migrasi, 'kolom siklus.jadwal_petik_hari' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='jadwal_petik_hari')) as ok
  union all
  select '0026' as migrasi, 'constraint siklus_jadwal_petik_hari_check' as deskripsi, (exists(select 1 from pg_constraint where conname='siklus_jadwal_petik_hari_check')) as ok
  union all
  select '0026' as migrasi, 'constraint kuitansi_jenis_check' as deskripsi, (exists(select 1 from pg_constraint where conname='kuitansi_jenis_check')) as ok
  union all
  select '0026' as migrasi, 'constraint kuitansi_sumber_check' as deskripsi, (exists(select 1 from pg_constraint where conname='kuitansi_sumber_check')) as ok
  union all
  select '0026' as migrasi, 'function trg_kuitansi_setoran' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='trg_kuitansi_setoran')) as ok
  union all
  select '0027' as migrasi, 'kolom kuitansi.ttd_pengelola_oleh' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='kuitansi' and column_name='ttd_pengelola_oleh')) as ok
  union all
  select '0027' as migrasi, 'kolom kuitansi.ttd_pengelola_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='kuitansi' and column_name='ttd_pengelola_at')) as ok
  union all
  select '0028' as migrasi, 'kolom periode.omzet' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode' and column_name='omzet')) as ok
  union all
  select '0028' as migrasi, 'kolom periode.biaya' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='periode' and column_name='biaya')) as ok
  union all
  select '0029' as migrasi, 'kolom petikan.periode_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petikan' and column_name='periode_id')) as ok
  union all
  select '0029' as migrasi, 'kolom pengeluaran.periode_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengeluaran' and column_name='periode_id')) as ok
  union all
  select '0029' as migrasi, 'function tolak_ubah_ledger_kecuali_periode' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='tolak_ubah_ledger_kecuali_periode')) as ok
  union all
  select '0029' as migrasi, 'index petikan_periode_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='petikan_periode_idx')) as ok
  union all
  select '0029' as migrasi, 'index pengeluaran_periode_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pengeluaran_periode_idx')) as ok
  union all
  select '0031' as migrasi, 'constraint aplikasi_jenis_check' as deskripsi, (exists(select 1 from pg_constraint where conname='aplikasi_jenis_check')) as ok
  union all
  select '0031' as migrasi, 'constraint pengamatan_jenis_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pengamatan_jenis_check')) as ok
  union all
  select '0031' as migrasi, 'kolom pengamatan.curah_hujan_mm' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengamatan' and column_name='curah_hujan_mm')) as ok
  union all
  select '0031' as migrasi, 'kolom pengamatan.keterangan_cuaca' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengamatan' and column_name='keterangan_cuaca')) as ok
  union all
  select '0031' as migrasi, 'kolom siklus.varietas' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='varietas')) as ok
  union all
  select '0031' as migrasi, 'kolom siklus.target_kg' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='target_kg')) as ok
  union all
  select '0031' as migrasi, 'kolom siklus.target_omzet' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='target_omzet')) as ok
  union all
  select '0031' as migrasi, 'kolom siklus.fase' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='fase')) as ok
  union all
  select '0031' as migrasi, 'constraint pengeluaran_kategori_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pengeluaran_kategori_check')) as ok
  union all
  select '0032' as migrasi, 'constraint aplikasi_jenis_check' as deskripsi, (exists(select 1 from pg_constraint where conname='aplikasi_jenis_check')) as ok
  union all
  select '0032' as migrasi, 'kolom pengamatan.cuaca' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengamatan' and column_name='cuaca')) as ok
  union all
  select '0033' as migrasi, 'constraint aplikasi_jenis_check' as deskripsi, (exists(select 1 from pg_constraint where conname='aplikasi_jenis_check')) as ok
  union all
  select '0033' as migrasi, 'kolom aplikasi.target_serangan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='aplikasi' and column_name='target_serangan')) as ok
  union all
  select '0033' as migrasi, 'kolom pengeluaran.kegiatan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengeluaran' and column_name='kegiatan')) as ok
  union all
  select '0033' as migrasi, 'index idx_pengeluaran_kegiatan' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='idx_pengeluaran_kegiatan')) as ok
  union all
  select '0034' as migrasi, 'kolom aplikasi.pekerja_ids' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='aplikasi' and column_name='pekerja_ids')) as ok
  union all
  select '0034' as migrasi, 'kolom aplikasi.waktu' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='aplikasi' and column_name='waktu')) as ok
  union all
  select '0035' as migrasi, 'kolom siklus.jadwal_penyiraman_hari' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='jadwal_penyiraman_hari')) as ok
  union all
  select '0036' as migrasi, 'kolom petak.target_kg' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='petak' and column_name='target_kg')) as ok
  union all
  select '0036' as migrasi, 'constraint aplikasi_jenis_check' as deskripsi, (exists(select 1 from pg_constraint where conname='aplikasi_jenis_check')) as ok
  union all
  select '0037', 'pekerja.siklus_id nullable', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pekerja' and column_name='siklus_id' and is_nullable='YES'))
  union all
  select '0038', 'absensi tanpa siklus yang sebetulnya bisa ditautkan', (not exists(select 1 from public.absensi a where a.siklus_id is null and (exists(select 1 from public.petikan p where p.id=a.petikan_id) or exists(select 1 from public.petak pt where pt.id=a.petak_id) or exists(select 1 from public.pekerja pk where pk.id=a.pekerja_id))))
  union all
  select '0039', 'constraint peran chat bukti', (exists(select 1 from pg_constraint where conname='chat_telegram_peran_check' and pg_get_constraintdef(oid) like '%bukti%'))
  union all
  select '0040', 'tabel toko', (to_regclass('public.toko') is not null)
  union all
  select '0040', 'pembelian.toko_id', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='toko_id'))
  union all
  select '0041', 'produk.unsur_hara dan bahan_aktif', ((select count(*)=2 from information_schema.columns where table_schema='public' and table_name='produk' and column_name in ('unsur_hara','bahan_aktif')))
  union all
  select '0042', 'pembelian.nomor_nota', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='nomor_nota'))
  union all
  select '0043', 'pembelian.void_untuk_kelompok_id', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='void_untuk_kelompok_id'))
  union all
  select '0044', 'kolom standar kemasan pembelian', ((select count(*)=7 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name in ('jumlah_kemasan','isi_per_kemasan','satuan_isi','harga_per_kemasan','harga_per_satuan_dasar','total_isi','jenis_kemasan')))
  union all
  select '0045', 'produk.kategori dan kelompok_barang', ((select count(*)=2 from information_schema.columns where table_schema='public' and table_name='produk' and column_name in ('kategori','kelompok_barang')))
  union all
  select '0046', 'indeks nama produk unik ternormalisasi', (exists(select 1 from pg_indexes where schemaname='public' and indexname='produk_nama_normalized_uq'))
  union all
  select '0047', 'function transfer antar akun', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_transfer_antar_akun'))
  union all
  select '0048', 'tabel rekonsiliasi akun', (to_regclass('public.rekonsiliasi_akun') is not null)
  union all
  select '0049', 'pembelian.jenis_kemasan', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='jenis_kemasan'))
  union all
  select '0050', 'sumber dana campuran pembelian', (exists(select 1 from pg_constraint where conrelid='public.pembelian'::regclass and conname='pembelian_sumber_dana_check' and pg_get_constraintdef(oid) like '%campuran%'))
  union all
  select '0051', 'tabel catatan harga stok', (to_regclass('public.catatan_harga_stok') is not null)
  union all
  select '0052', 'pembelian.total generated', (exists(select 1 from pg_attribute where attrelid='public.pembelian'::regclass and attname='total' and attgenerated='s'))
  union all
  select '0053', 'constraint toko wajib pembelian', (exists(select 1 from pg_constraint where conrelid='public.pembelian'::regclass and conname='pembelian_toko_wajib_check'))
  union all
  select '0054', 'produk.merek', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='merek'))
  union all
  select '0055', 'function simpan nota pembelian atomik', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_nota_pembelian'))
  union all
  select '0056', 'tabel lokasi cadangan', (to_regclass('public.cadangan_lokasi') is not null)
  union all
  select '0056', 'function pindah cadangan antar akun', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='pindah_cadangan_antar_akun'))
  union all
  select '0057', 'view saldo dana siklus', (to_regclass('public.saldo_dana_siklus') is not null)
  union all
  select '0057', 'view saldo akun siklus', (to_regclass('public.saldo_akun_siklus') is not null)
  union all
  select '0057', 'kontrol saldo lintas siklus aktif', (exists(select 1 from public.kontrol_dana_siklus where id=true and aktif=true))
  union all
  select '0057', 'function catat bayar cadangan', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_bayar_cadangan'))
  union all
  select '0058', 'siklus.cadangan_setelah_modal', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='cadangan_setelah_modal'))
  union all
  select '0058', 'function simpan rekap periode terpadu', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_rekap_periode_terpadu'))
  union all
  select '0058', 'function bayar talangan terpadu', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_talangan_terpadu'))
  union all
  select '0059', 'setoran.kelompok_id', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='setoran' and column_name='kelompok_id'))
  union all
  select '0059', 'function catat setoran akun', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_setoran_akun'))
  union all
  select '0060', 'function bayar investor terpadu', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_investor_terpadu'))
  union all
  select '0061', 'kas_masuk.periode_id', (exists(select 1 from information_schema.columns where table_schema='public' and table_name='kas_masuk' and column_name='periode_id'))
  union all
  select '0061', 'view penerimaan panen tersedia', (to_regclass('public.penerimaan_panen_tersedia') is not null)
  union all
  select '0061', 'function catat pelunasan piutang akun', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_pelunasan_piutang_akun'))
  union all
  select '0062', 'function simpan pengeluaran akun', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_pengeluaran_akun'))
  union all
  select '0063', 'tabel kontribusi non tunai', (to_regclass('public.kontribusi_non_tunai') is not null)
  union all
  select '0063', 'function catat kontribusi non tunai', (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_kontribusi_non_tunai'))
  union all
  select '0064', 'tabel hak aset pengelola saat penutupan', (to_regclass('public.penutupan_aset_pengelola') is not null)
) t order by migrasi, deskripsi;
