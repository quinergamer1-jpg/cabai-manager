import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,"0")}`;
try {
  await db.exec(`
    create function public.is_pengelola() returns boolean language sql as 'select true';
    create schema auth;
    create function auth.uid() returns uuid language sql as 'select ''00000000-0000-0000-0000-000000000011''::uuid';
    create table public.pengguna(id uuid primary key,auth_id uuid,aktif boolean);
    insert into public.pengguna values ('${id(11)}','${id(11)}',true);
    create table public.siklus(id uuid primary key, ditutup_at timestamptz);
    create table public.produk(id uuid primary key);
    create table public.pembelian(siklus_id uuid,produk_id uuid,jumlah numeric);
    create table public.aplikasi(
      id uuid primary key, siklus_id uuid not null, tanggal date not null,
      jenis text not null, petak_id uuid, produk_id uuid not null, dosis numeric,
      satuan_dosis text, volume_air_liter numeric, suhu_c numeric,
      target_serangan text, jumlah_habis numeric not null, waktu time,
      pekerja_ids uuid[], cuaca text, catatan text, created_by uuid
    );
    create table public.absensi(
      id uuid primary key, siklus_id uuid not null, pekerja_id uuid not null,
      petak_id uuid, tanggal date not null, kegiatan text,
      jumlah_hari numeric not null, upah bigint not null, terbayar bigint,
      status_bayar text, created_by uuid, slip_pembayaran_id uuid, dibayar_at timestamptz,
      jenis_kegiatan text, koreksi_untuk_id uuid, dibatalkan_at timestamptz,
      alasan_koreksi text, upah_asal bigint
    );
    create table public.pengeluaran(id uuid primary key, total bigint check(total >= 0));
    create function public.simpan_pengeluaran_akun(p_baris jsonb) returns void
    language plpgsql as $$ begin
      if exists(select 1 from jsonb_array_elements(p_baris) x where (x->>'total')::bigint=999) then
        raise exception 'akun/saldo uji gagal';
      end if;
      insert into public.pengeluaran(id,total)
      select (x->>'id')::uuid,(x->>'total')::bigint from jsonb_array_elements(p_baris) x;
    end; $$;
    create table public.slip_pembayaran(
      id uuid primary key default gen_random_uuid(),
      token_akses uuid not null default gen_random_uuid(),
      pekerja_id uuid not null, nama_pekerja text not null, siklus_id uuid,
      total_upah bigint not null, jumlah_catatan integer not null, rincian jsonb not null,
      metode_bayar text not null, sumber_dana text, created_by uuid
    );
    create table public.utang(
      id uuid primary key, siklus_id uuid not null, tanggal date not null,
      pihak text not null, jenis text not null, barang_jasa text,
      jumlah bigint not null check(jumlah > 0), keterangan text,
      referensi_tabel text, referensi_id uuid, created_by uuid
    );
    insert into siklus values ('${id(1)}',null);
    insert into produk values ('${id(3)}');
    insert into pembelian values ('${id(1)}','${id(3)}',100);
  `);
  const migration = await Promise.all([
    readFile(new URL("../../supabase/migrations/0074_aktivitas_lapangan_terpadu.sql", import.meta.url), "utf8"),
    readFile(new URL("../../supabase/migrations/0075_operasional_terpadu.sql", import.meta.url), "utf8"),
    readFile(new URL("../../supabase/migrations/0076_koreksi_absensi_terpadu.sql", import.meta.url), "utf8"),
    readFile(new URL("../../supabase/migrations/0077_utang_updated_by.sql", import.meta.url), "utf8"),
  ]);
  await db.exec(migration.join("\n"));
  assert.equal((await db.query("select exists(select 1 from information_schema.columns where table_schema='public' and table_name='utang' and column_name='updated_by') as ada")).rows[0].ada, true);
  const aplikasi = [{ id:id(2), siklus_id:id(1), tanggal:"2027-01-02", jenis:"semprot", produk_id:id(3), jumlah_habis:10 }];
  const absensi = [{ id:id(4), siklus_id:id(1), pekerja_id:id(5), tanggal:"2027-01-02", jumlah_hari:0.5, upah:25000, terbayar:0, status_bayar:"belum" }];
  const utang = [{ id:id(6), siklus_id:id(1), tanggal:"2027-01-02", pihak:"Pengelola", jenis:"lainnya", barang_jasa:"Kopi (biaya aktivitas)", jumlah:12000, referensi_tabel:"aplikasi", referensi_id:id(2) }];
  await db.query("select public.simpan_aktivitas_lapangan_terpadu($1,$2,'[]',$3)", [JSON.stringify(aplikasi),JSON.stringify(absensi),JSON.stringify(utang)]);
  assert.equal(Number((await db.query("select count(*) n from aplikasi")).rows[0].n),1);
  assert.equal(Number((await db.query("select count(*) n from absensi")).rows[0].n),1);
  assert.equal((await db.query("select pihak from utang")).rows[0].pihak,"Pengelola");

  await db.query("select public.simpan_absensi_mingguan_terpadu($1,'[]')", [JSON.stringify([
    { id:id(10), siklus_id:id(1), pekerja_id:id(5), tanggal:"2027-01-03", jumlah_hari:1, upah:55000, terbayar:0, status_bayar:"belum" },
  ])]);
  assert.equal(Number((await db.query("select count(*) n from absensi")).rows[0].n),2);

  const aplikasiGagal = [{ ...aplikasi[0], id:id(7) }];
  await assert.rejects(() => db.query("select public.simpan_aktivitas_lapangan_terpadu($1,$2,$3,'[]')", [
    JSON.stringify(aplikasiGagal),JSON.stringify([{ ...absensi[0], id:id(8) }]),
    JSON.stringify([{ id:id(9), total:999 }]),
  ]));
  assert.equal(Number((await db.query("select count(*) n from aplikasi")).rows[0].n),1);
  assert.equal(Number((await db.query("select count(*) n from absensi")).rows[0].n),2);
  assert.equal(Number((await db.query("select count(*) n from pengeluaran")).rows[0].n),0);

  const slip = {
    pekerja_id:id(5), nama_pekerja:"Pekerja Uji", siklus_id:id(1),
    total_upah:25000, jumlah_catatan:1,
    rincian:[{absensi_id:id(4),dibayar:25000}], metode_bayar:"tunai",
    sumber_dana:"kas", created_by:id(11),
  };
  const biayaUpah = [{ id:id(12), siklus_id:id(1), total:25000 }];
  const hasilSlip = await db.query(
    "select * from public.bayar_upah_terpadu($1,$2,$3)",
    [JSON.stringify(slip), JSON.stringify([{absensi_id:id(4),dibayar:25000}]), JSON.stringify(biayaUpah)],
  );
  assert.ok(hasilSlip.rows[0].token_akses);
  assert.equal(Number((await db.query("select terbayar from absensi where id=$1",[id(4)])).rows[0].terbayar),25000);
  assert.equal(Number((await db.query("select count(*) n from slip_pembayaran")).rows[0].n),1);

  const slipGagal = { ...slip, total_upah:10000, jumlah_catatan:1 };
  await assert.rejects(() => db.query(
    "select * from public.bayar_upah_terpadu($1,$2,$3)",
    [JSON.stringify(slipGagal), JSON.stringify([{absensi_id:id(4),dibayar:10000}]), JSON.stringify([{id:id(13),siklus_id:id(1),total:999}])],
  ));
  assert.equal(Number((await db.query("select count(*) n from slip_pembayaran")).rows[0].n),1);
  assert.equal(Number((await db.query("select terbayar from absensi where id=$1",[id(4)])).rows[0].terbayar),25000);

  const absOperasional = [{
    id:id(14), siklus_id:id(1), pekerja_id:id(5), tanggal:"2027-01-04",
    jumlah_hari:1, upah:40000, terbayar:40000, status_bayar:"lunas",
  }];
  await db.query("select public.simpan_operasional_terpadu($1,$2,$3)", [
    JSON.stringify(absOperasional), JSON.stringify([{id:id(15),siklus_id:id(1),total:40000,akun_id:id(18),sumber_dana:"kas"}]),
    JSON.stringify([{siklus_id:id(1),tanggal:"2027-01-04",pihak:"Pengelola",jenis:"jasa",barang_jasa:"BBM",jumlah:5000}]),
  ]);
  assert.equal(Number((await db.query("select count(*) n from pengeluaran")).rows[0].n),2);
  assert.equal(Number((await db.query("select count(*) n from utang")).rows[0].n),2);
  await assert.rejects(() => db.query("select public.simpan_operasional_terpadu($1,$2,$3)", [
    JSON.stringify([{...absOperasional[0],id:id(16)}]),
    JSON.stringify([{id:id(17),siklus_id:id(1),total:999,akun_id:id(18),sumber_dana:"kas"}]),
    JSON.stringify([{siklus_id:id(1),tanggal:"2027-01-04",pihak:"Pemberi",jenis:"jasa",barang_jasa:"Makan",jumlah:1000}]),
  ]));
  assert.equal(Number((await db.query("select count(*) n from absensi")).rows[0].n),3);
  assert.equal(Number((await db.query("select count(*) n from utang")).rows[0].n),2);
  const pengganti = await db.query("select public.koreksi_absensi_terpadu($1,$2) id", [
    id(10), JSON.stringify({tanggal:"2027-01-06",jumlah_hari:1,upah:60000,kegiatan:"Ganti catatan",alasan:"Tanggal awal salah"}),
  ]);
  assert.ok(pengganti.rows[0].id);
  assert.equal(Number((await db.query("select count(*) n from v_absensi_aktif")).rows[0].n),3);
  assert.equal(Number((await db.query("select upah from absensi where id=$1",[id(10)])).rows[0].upah),55000);
  await assert.rejects(() => db.query("update absensi set upah=123 where id=$1",[id(10)]));
  console.log("Simpan aktivitas, upah, dan utang atomik; kegagalan pengeluaran membatalkan seluruh baris.");
} finally { await db.close(); }
