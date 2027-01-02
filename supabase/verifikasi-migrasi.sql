-- Verifikasi migrasi Supabase — digenerate otomatis
-- Jalankan di SQL Editor, lalu kirim hasilnya (kolom ok = false berarti
-- objek dari migrasi tsb BELUM ada di database).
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
  select '0001' as migrasi, 'trigger ledger_setoran pada setoran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='setoran' and tg.tgname='ledger_setoran')) as ok
  union all
  select '0001' as migrasi, 'trigger ledger_pembelian pada pembelian' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembelian' and tg.tgname='ledger_pembelian')) as ok
  union all
  select '0001' as migrasi, 'trigger ledger_aplikasi pada aplikasi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='aplikasi' and tg.tgname='ledger_aplikasi')) as ok
  union all
  select '0001' as migrasi, 'trigger ledger_petikan pada petikan' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='petikan' and tg.tgname='ledger_petikan')) as ok
  union all
  select '0001' as migrasi, 'trigger ledger_pengeluaran pada pengeluaran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pengeluaran' and tg.tgname='ledger_pengeluaran')) as ok
  union all
  select '0001' as migrasi, 'trigger ledger_cadangan pada cadangan_mutasi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='cadangan_mutasi' and tg.tgname='ledger_cadangan')) as ok
  union all
  select '0001' as migrasi, 'trigger ledger_talangan pada talangan' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='talangan' and tg.tgname='ledger_talangan')) as ok
  union all
  select '0001' as migrasi, 'trigger kunci_siklus pada siklus' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='siklus' and tg.tgname='kunci_siklus')) as ok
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
  select '0009' as migrasi, 'trigger isi_akun_default_trg pada kas_masuk' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='kas_masuk' and tg.tgname='isi_akun_default_trg')) as ok
  union all
  select '0009' as migrasi, 'trigger isi_akun_default_trg pada pengeluaran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pengeluaran' and tg.tgname='isi_akun_default_trg')) as ok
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
  select '0021' as migrasi, 'trigger isi_akun_default_trg pada utang_pelunasan' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='utang_pelunasan' and tg.tgname='isi_akun_default_trg')) as ok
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
  select '0022' as migrasi, 'trigger kuitansi_penutupan_porsi_trg pada penutupan_porsi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='penutupan_porsi' and tg.tgname='kuitansi_penutupan_porsi_trg')) as ok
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
  select '0023' as migrasi, 'trigger kuitansi_pembayaran_investor_trg pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembayaran_investor' and tg.tgname='kuitansi_pembayaran_investor_trg')) as ok
  union all
  select '0023' as migrasi, 'trigger hapus_kuitansi_pembayaran_trg pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembayaran_investor' and tg.tgname='hapus_kuitansi_pembayaran_trg')) as ok
  union all
  select '0023' as migrasi, 'trigger audit_perubahan_trg pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembayaran_investor' and tg.tgname='audit_perubahan_trg')) as ok
  union all
  select '0023' as migrasi, 'trigger sentuh_updated_trg pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembayaran_investor' and tg.tgname='sentuh_updated_trg')) as ok
  union all
  select '0023' as migrasi, 'trigger isi_created_by_trg pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembayaran_investor' and tg.tgname='isi_created_by_trg')) as ok
  union all
  select '0023' as migrasi, 'trigger isi_deleted_by_trg pada pembayaran_investor' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembayaran_investor' and tg.tgname='isi_deleted_by_trg')) as ok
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
  select '0026' as migrasi, 'trigger kuitansi_setoran_trg pada setoran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='setoran' and tg.tgname='kuitansi_setoran_trg')) as ok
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
  select '0029' as migrasi, 'trigger ledger_petikan pada petikan' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='petikan' and tg.tgname='ledger_petikan')) as ok
  union all
  select '0029' as migrasi, 'trigger ledger_pengeluaran pada pengeluaran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pengeluaran' and tg.tgname='ledger_pengeluaran')) as ok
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
  select '0039' as migrasi, 'constraint chat_telegram_peran_check' as deskripsi, (exists(select 1 from pg_constraint where conname='chat_telegram_peran_check')) as ok
  union all
  select '0040' as migrasi, 'tabel toko' as deskripsi, (to_regclass('public.toko') is not null) as ok
  union all
  select '0040' as migrasi, 'kolom pembelian.toko_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='toko_id')) as ok
  union all
  select '0040' as migrasi, 'index toko_nama_lower_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='toko_nama_lower_idx')) as ok
  union all
  select '0040' as migrasi, 'index pembelian_toko_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_toko_idx')) as ok
  union all
  select '0040' as migrasi, 'policy pengelola_all pada toko' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='toko' and policyname='pengelola_all')) as ok
  union all
  select '0041' as migrasi, 'kolom produk.unsur_hara' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='unsur_hara')) as ok
  union all
  select '0041' as migrasi, 'kolom produk.bahan_aktif' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='bahan_aktif')) as ok
  union all
  select '0042' as migrasi, 'kolom pembelian.nomor_nota' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='nomor_nota')) as ok
  union all
  select '0043' as migrasi, 'constraint pembelian_jumlah_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_jumlah_check')) as ok
  union all
  select '0043' as migrasi, 'kolom pembelian.keterangan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='keterangan')) as ok
  union all
  select '0043' as migrasi, 'kolom pembelian.void_untuk_kelompok_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='void_untuk_kelompok_id')) as ok
  union all
  select '0043' as migrasi, 'constraint pembelian_bayar_jumlah_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_bayar_jumlah_check')) as ok
  union all
  select '0044' as migrasi, 'kolom produk.satuan_stok' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='satuan_stok')) as ok
  union all
  select '0044' as migrasi, 'constraint produk_satuan_stok_check' as deskripsi, (exists(select 1 from pg_constraint where conname='produk_satuan_stok_check')) as ok
  union all
  select '0044' as migrasi, 'kolom pembelian.jumlah_kemasan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='jumlah_kemasan')) as ok
  union all
  select '0044' as migrasi, 'kolom pembelian.isi_per_kemasan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='isi_per_kemasan')) as ok
  union all
  select '0044' as migrasi, 'kolom pembelian.satuan_isi' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='satuan_isi')) as ok
  union all
  select '0044' as migrasi, 'kolom pembelian.harga_per_kemasan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='harga_per_kemasan')) as ok
  union all
  select '0044' as migrasi, 'kolom pembelian.harga_per_satuan_dasar' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='harga_per_satuan_dasar')) as ok
  union all
  select '0044' as migrasi, 'kolom pembelian.total_isi' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='total_isi')) as ok
  union all
  select '0044' as migrasi, 'index pembelian_produk_toko_tanggal_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_produk_toko_tanggal_idx')) as ok
  union all
  select '0045' as migrasi, 'kolom produk.kategori' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='kategori')) as ok
  union all
  select '0045' as migrasi, 'kolom produk.kelompok_barang' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='kelompok_barang')) as ok
  union all
  select '0045' as migrasi, 'constraint produk_kelompok_barang_check' as deskripsi, (exists(select 1 from pg_constraint where conname='produk_kelompok_barang_check')) as ok
  union all
  select '0045' as migrasi, 'constraint pembelian_sumber_dana_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_sumber_dana_check')) as ok
  union all
  select '0045' as migrasi, 'index produk_kategori_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='produk_kategori_idx')) as ok
  union all
  select '0045' as migrasi, 'index pembelian_sumber_dana_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembelian_sumber_dana_idx')) as ok
  union all
  select '0046' as migrasi, 'index produk_nama_normalized_uq' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='produk_nama_normalized_uq')) as ok
  union all
  select '0046' as migrasi, 'index toko_nama_normalized_uq' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='toko_nama_normalized_uq')) as ok
  union all
  select '0047' as migrasi, 'function catat_transfer_antar_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_transfer_antar_akun')) as ok
  union all
  select '0048' as migrasi, 'tabel rekonsiliasi_akun' as deskripsi, (to_regclass('public.rekonsiliasi_akun') is not null) as ok
  union all
  select '0048' as migrasi, 'policy pengelola_baca_tambah pada rekonsiliasi_akun' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='rekonsiliasi_akun' and policyname='pengelola_baca_tambah')) as ok
  union all
  select '0049' as migrasi, 'kolom pembelian.jenis_kemasan' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='jenis_kemasan')) as ok
  union all
  select '0050' as migrasi, 'constraint pembelian_sumber_dana_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_sumber_dana_check')) as ok
  union all
  select '0051' as migrasi, 'tabel catatan_harga_stok' as deskripsi, (to_regclass('public.catatan_harga_stok') is not null) as ok
  union all
  select '0051' as migrasi, 'function periksa_catatan_harga_stok' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='periksa_catatan_harga_stok')) as ok
  union all
  select '0051' as migrasi, 'policy pengelola_all pada catatan_harga_stok' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='catatan_harga_stok' and policyname='pengelola_all')) as ok
  union all
  select '0051' as migrasi, 'trigger periksa_catatan_harga pada catatan_harga_stok' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='catatan_harga_stok' and tg.tgname='periksa_catatan_harga')) as ok
  union all
  select '0051' as migrasi, 'trigger catatan_harga_tetap pada catatan_harga_stok' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='catatan_harga_stok' and tg.tgname='catatan_harga_tetap')) as ok
  union all
  select '0052' as migrasi, 'kolom pembelian.subtotal_barang' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='subtotal_barang')) as ok
  union all
  select '0052' as migrasi, 'kolom pembelian.total' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pembelian' and column_name='total')) as ok
  union all
  select '0053' as migrasi, 'constraint pembelian_toko_wajib_check' as deskripsi, (exists(select 1 from pg_constraint where conname='pembelian_toko_wajib_check')) as ok
  union all
  select '0054' as migrasi, 'kolom produk.merek' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='produk' and column_name='merek')) as ok
  union all
  select '0055' as migrasi, 'function simpan_nota_pembelian' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_nota_pembelian')) as ok
  union all
  select '0056' as migrasi, 'tabel cadangan_lokasi' as deskripsi, (to_regclass('public.cadangan_lokasi') is not null) as ok
  union all
  select '0056' as migrasi, 'kolom cadangan_mutasi.akun_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='cadangan_mutasi' and column_name='akun_id')) as ok
  union all
  select '0056' as migrasi, 'kolom cadangan_mutasi.pembelian_kelompok_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='cadangan_mutasi' and column_name='pembelian_kelompok_id')) as ok
  union all
  select '0056' as migrasi, 'function periksa_lokasi_cadangan' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='periksa_lokasi_cadangan')) as ok
  union all
  select '0056' as migrasi, 'function periksa_pemakaian_cadangan' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='periksa_pemakaian_cadangan')) as ok
  union all
  select '0056' as migrasi, 'function simpan_nota_pembelian' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_nota_pembelian')) as ok
  union all
  select '0056' as migrasi, 'function catat_penarikan_cadangan' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_penarikan_cadangan')) as ok
  union all
  select '0056' as migrasi, 'function pindah_cadangan_antar_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='pindah_cadangan_antar_akun')) as ok
  union all
  select '0056' as migrasi, 'policy pengelola_all pada cadangan_lokasi' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='cadangan_lokasi' and policyname='pengelola_all')) as ok
  union all
  select '0056' as migrasi, 'trigger periksa_lokasi_cadangan_trg pada cadangan_lokasi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='cadangan_lokasi' and tg.tgname='periksa_lokasi_cadangan_trg')) as ok
  union all
  select '0057' as migrasi, 'tabel alokasi_dana_siklus' as deskripsi, (to_regclass('public.alokasi_dana_siklus') is not null) as ok
  union all
  select '0057' as migrasi, 'tabel kontrol_dana_siklus' as deskripsi, (to_regclass('public.kontrol_dana_siklus') is not null) as ok
  union all
  select '0057' as migrasi, 'function periksa_saldo_dana_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='periksa_saldo_dana_akun')) as ok
  union all
  select '0057' as migrasi, 'function catat_alokasi_dana_siklus' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_alokasi_dana_siklus')) as ok
  union all
  select '0057' as migrasi, 'function aktifkan_kontrol_dana_siklus' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='aktifkan_kontrol_dana_siklus')) as ok
  union all
  select '0057' as migrasi, 'function periksa_aktivasi_dana_siklus' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='periksa_aktivasi_dana_siklus')) as ok
  union all
  select '0057' as migrasi, 'function jaga_saldo_dana_siklus' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='jaga_saldo_dana_siklus')) as ok
  union all
  select '0057' as migrasi, 'function catat_bayar_cadangan' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_bayar_cadangan')) as ok
  union all
  select '0057' as migrasi, 'function kunci_lokasi_setelah_aktivasi' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='kunci_lokasi_setelah_aktivasi')) as ok
  union all
  select '0057' as migrasi, 'function jaga_saldo_awal_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='jaga_saldo_awal_akun')) as ok
  union all
  select '0057' as migrasi, 'function pindah_cadangan_antar_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='pindah_cadangan_antar_akun')) as ok
  union all
  select '0057' as migrasi, 'policy pengelola_all pada alokasi_dana_siklus' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='alokasi_dana_siklus' and policyname='pengelola_all')) as ok
  union all
  select '0057' as migrasi, 'policy pengelola_all pada kontrol_dana_siklus' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='kontrol_dana_siklus' and policyname='pengelola_all')) as ok
  union all
  select '0057' as migrasi, 'trigger periksa_aktivasi_dana_siklus pada kontrol_dana_siklus' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='kontrol_dana_siklus' and tg.tgname='periksa_aktivasi_dana_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger kunci_lokasi_setelah_aktivasi pada cadangan_lokasi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='cadangan_lokasi' and tg.tgname='kunci_lokasi_setelah_aktivasi')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_awal_akun pada akun_dana' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='akun_dana' and tg.tgname='jaga_saldo_awal_akun')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada kas_masuk' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='kas_masuk' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada kas_keluar' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='kas_keluar' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada setoran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='setoran' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada talangan' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='talangan' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada pengeluaran' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pengeluaran' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada pembelian' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembelian' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada pembelian_bayar' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='pembelian_bayar' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada cadangan_mutasi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='cadangan_mutasi' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0057' as migrasi, 'trigger jaga_saldo_siklus pada alokasi_dana_siklus' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='alokasi_dana_siklus' and tg.tgname='jaga_saldo_siklus')) as ok
  union all
  select '0078' as migrasi, 'kontrol dana siklus sudah aktif setelah rekonsiliasi' as deskripsi, (exists(select 1 from public.kontrol_dana_siklus where id=true and aktif=true)) as ok
  union all
  select '0058' as migrasi, 'kolom siklus.cadangan_setelah_modal' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='siklus' and column_name='cadangan_setelah_modal')) as ok
  union all
  select '0058' as migrasi, 'function simpan_rekap_periode_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_rekap_periode_terpadu')) as ok
  union all
  select '0058' as migrasi, 'function bayar_talangan_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_talangan_terpadu')) as ok
  union all
  select '0059' as migrasi, 'kolom setoran.kelompok_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='setoran' and column_name='kelompok_id')) as ok
  union all
  select '0059' as migrasi, 'function catat_setoran_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_setoran_akun')) as ok
  union all
  select '0059' as migrasi, 'index setoran_kelompok_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='setoran_kelompok_idx')) as ok
  union all
  select '0060' as migrasi, 'function bayar_investor_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_investor_terpadu')) as ok
  union all
  select '0061' as migrasi, 'kolom kas_masuk.periode_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='kas_masuk' and column_name='periode_id')) as ok
  union all
  select '0061' as migrasi, 'function catat_pelunasan_piutang_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_pelunasan_piutang_akun')) as ok
  union all
  select '0061' as migrasi, 'function simpan_rekap_periode_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_rekap_periode_terpadu')) as ok
  union all
  select '0062' as migrasi, 'function simpan_pengeluaran_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_pengeluaran_akun')) as ok
  union all
  select '0063' as migrasi, 'tabel kontribusi_non_tunai' as deskripsi, (to_regclass('public.kontribusi_non_tunai') is not null) as ok
  union all
  select '0063' as migrasi, 'function catat_kontribusi_non_tunai' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_kontribusi_non_tunai')) as ok
  union all
  select '0063' as migrasi, 'index kontribusi_non_tunai_satu_pembalik' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kontribusi_non_tunai_satu_pembalik')) as ok
  union all
  select '0063' as migrasi, 'policy pengelola_all pada kontribusi_non_tunai' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='kontribusi_non_tunai' and policyname='pengelola_all')) as ok
  union all
  select '0064' as migrasi, 'tabel penutupan_aset_pengelola' as deskripsi, (to_regclass('public.penutupan_aset_pengelola') is not null) as ok
  union all
  select '0064' as migrasi, 'policy pengelola_all pada penutupan_aset_pengelola' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='penutupan_aset_pengelola' and policyname='pengelola_all')) as ok
  union all
  select '0065' as migrasi, 'function catat_pelunasan_utang_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_pelunasan_utang_terpadu')) as ok
  union all
  select '0066' as migrasi, 'function bayar_penutupan_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_penutupan_terpadu')) as ok
  union all
  select '0067' as migrasi, 'function simpan_petikan_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_petikan_terpadu')) as ok
  union all
  select '0068' as migrasi, 'tabel pembayaran_pengelola' as deskripsi, (to_regclass('public.pembayaran_pengelola') is not null) as ok
  union all
  select '0068' as migrasi, 'function bayar_pihak_pengelola_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_pihak_pengelola_terpadu')) as ok
  union all
  select '0068' as migrasi, 'index pembayaran_pengelola_siklus_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pembayaran_pengelola_siklus_idx')) as ok
  union all
  select '0068' as migrasi, 'policy pengelola_all pada pembayaran_pengelola' as deskripsi, (exists(select 1 from pg_policies where schemaname='public' and tablename='pembayaran_pengelola' and policyname='pengelola_all')) as ok
  union all
  select '0069' as migrasi, 'kolom kontribusi_non_tunai.investor_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='kontribusi_non_tunai' and column_name='investor_id')) as ok
  union all
  select '0069' as migrasi, 'kolom penutupan_porsi.kontribusi_non_tunai' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='penutupan_porsi' and column_name='kontribusi_non_tunai')) as ok
  union all
  select '0069' as migrasi, 'function catat_kontribusi_non_tunai_berpihak' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='catat_kontribusi_non_tunai_berpihak')) as ok
  union all
  select '0069' as migrasi, 'index kontribusi_non_tunai_investor_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='kontribusi_non_tunai_investor_idx')) as ok
  union all
  select '0070' as migrasi, 'function tutup_siklus_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='tutup_siklus_terpadu')) as ok
  union all
  select '0071' as migrasi, 'kolom pengeluaran.petikan_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengeluaran' and column_name='petikan_id')) as ok
  union all
  select '0071' as migrasi, 'function simpan_pengeluaran_akun' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_pengeluaran_akun')) as ok
  union all
  select '0071' as migrasi, 'index pengeluaran_petikan_idx' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='pengeluaran_petikan_idx')) as ok
  union all
  select '0072' as migrasi, 'kolom pengamatan.jumlah_diperiksa' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengamatan' and column_name='jumlah_diperiksa')) as ok
  union all
  select '0072' as migrasi, 'kolom pengamatan.jumlah_terdampak' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='pengamatan' and column_name='jumlah_terdampak')) as ok
  union all
  select '0072' as migrasi, 'constraint pengamatan_sampel_pasangan_ck' as deskripsi, (exists(select 1 from pg_constraint where conname='pengamatan_sampel_pasangan_ck')) as ok
  union all
  select '0073' as migrasi, 'function koreksi_kontribusi_non_tunai_berpihak' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='koreksi_kontribusi_non_tunai_berpihak')) as ok
  union all
  select '0073' as migrasi, 'function validasi_total_aset_siklus_dari_ledger' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='validasi_total_aset_siklus_dari_ledger')) as ok
  union all
  select '0073' as migrasi, 'function tolak_perubahan_ledger_kontribusi_non_tunai' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='tolak_perubahan_ledger_kontribusi_non_tunai')) as ok
  union all
  select '0073' as migrasi, 'trigger siklus_aset_nilai_harus_sesuai_ledger pada siklus' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='siklus' and tg.tgname='siklus_aset_nilai_harus_sesuai_ledger')) as ok
  union all
  select '0073' as migrasi, 'trigger kontribusi_non_tunai_append_only pada kontribusi_non_tunai' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='kontribusi_non_tunai' and tg.tgname='kontribusi_non_tunai_append_only')) as ok
  union all
  select '0074' as migrasi, 'function simpan_aktivitas_lapangan_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_aktivitas_lapangan_terpadu')) as ok
  union all
  select '0074' as migrasi, 'function simpan_absensi_mingguan_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_absensi_mingguan_terpadu')) as ok
  union all
  select '0074' as migrasi, 'function bayar_upah_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='bayar_upah_terpadu')) as ok
  union all
  select '0075' as migrasi, 'function simpan_operasional_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='simpan_operasional_terpadu')) as ok
  union all
  select '0076' as migrasi, 'kolom absensi.koreksi_untuk_id' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='koreksi_untuk_id')) as ok
  union all
  select '0076' as migrasi, 'kolom absensi.dibatalkan_at' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='dibatalkan_at')) as ok
  union all
  select '0076' as migrasi, 'kolom absensi.alasan_koreksi' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='alasan_koreksi')) as ok
  union all
  select '0076' as migrasi, 'kolom absensi.upah_asal' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='absensi' and column_name='upah_asal')) as ok
  union all
  select '0076' as migrasi, 'function koreksi_absensi_terpadu' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='koreksi_absensi_terpadu')) as ok
  union all
  select '0076' as migrasi, 'function tolak_edit_langsung_absensi' as deskripsi, (exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='tolak_edit_langsung_absensi')) as ok
  union all
  select '0076' as migrasi, 'index absensi_satu_pembalik' as deskripsi, (exists(select 1 from pg_indexes where schemaname='public' and indexname='absensi_satu_pembalik')) as ok
  union all
  select '0076' as migrasi, 'trigger absensi_lindungi_ledger pada absensi' as deskripsi, (exists(select 1 from pg_trigger tg join pg_class c on c.oid=tg.tgrelid join pg_namespace n on n.oid=c.relnamespace where not tg.tgisinternal and n.nspname='public' and c.relname='absensi' and tg.tgname='absensi_lindungi_ledger')) as ok
  union all
  select '0077' as migrasi, 'kolom utang.updated_by' as deskripsi, (exists(select 1 from information_schema.columns where table_schema='public' and table_name='utang' and column_name='updated_by')) as ok
) t order by migrasi, deskripsi;
