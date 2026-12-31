// Jalankan dengan PGLITE_MODULE menunjuk modul @electric-sql/pglite.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
try {
  await db.exec(`
    create function public.is_pengelola() returns boolean language sql as 'select true';
    create table pengguna(id uuid primary key);
    create table siklus(id uuid primary key, ditutup_at timestamptz);
    create table akun_dana(id uuid primary key, nama text, aktif boolean, deleted_at timestamptz, saldo_awal bigint default 1000);
    create table periode(id uuid primary key, siklus_id uuid);
    create table cadangan_mutasi(id uuid primary key, siklus_id uuid, periode_id uuid,
      tanggal date, jenis text, jumlah bigint, saldo_sesudah bigint, keterangan text,
      created_by uuid, created_at timestamptz default now());
    create table kas_keluar(id uuid primary key, siklus_id uuid, tanggal date, tujuan text,
      referensi_id uuid, jumlah bigint, akun_id uuid, keterangan text, created_by uuid, metode text, deleted_at timestamptz);
    create table kas_masuk(id uuid primary key, siklus_id uuid, tanggal date, sumber text,
      referensi_id uuid, jumlah bigint, akun_id uuid, keterangan text, created_by uuid, deleted_at timestamptz);
    create table pembelian(id uuid, siklus_id uuid, tanggal date, supplier text, toko_id uuid,
      produk_id uuid, jumlah numeric, satuan text, harga_satuan bigint, subtotal_barang bigint,
      jumlah_kemasan numeric, jenis_kemasan text, isi_per_kemasan numeric, satuan_isi text,
      harga_per_kemasan bigint, harga_per_satuan_dasar bigint, total_isi numeric, ongkir bigint,
      kelompok_id uuid, nomor_nota int, sumber_dana text, metode text, akun_id uuid,
      bukti_ref text, created_by uuid, total bigint, deleted_at timestamptz);
    create table pembelian_bayar(id uuid default gen_random_uuid(), kelompok_id uuid, siklus_id uuid, tanggal date,
      sumber_dana text, metode text, akun_id uuid, jumlah bigint, created_by uuid, deleted_at timestamptz);
    create table pengeluaran(id uuid, siklus_id uuid, tanggal date, kategori text, barang_jasa text,
      kegiatan text, total bigint, sumber_dana text, akun_id uuid, metode text,
      status_anggaran text, created_by uuid, deleted_at timestamptz);
    create table investor(id uuid primary key, siklus_id uuid);
    create table setoran(id uuid primary key, investor_id uuid, akun_id uuid, jumlah bigint);
    create table talangan(id uuid primary key, akun_id uuid, siklus_id uuid, jumlah bigint);
    create table utang(id uuid, siklus_id uuid, tanggal date, pihak text, jenis text,
      barang_jasa text, jumlah bigint, referensi_tabel text, referensi_id uuid, created_by uuid);
  `);
  await db.exec(await readFile(new URL("../../supabase/migrations/0047_transfer_antar_akun.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../../supabase/migrations/0056_lokasi_cadangan.sql", import.meta.url), "utf8"));
  const siklus = "00000000-0000-0000-0000-000000000001";
  const kas = "00000000-0000-0000-0000-000000000002";
  const bank = "00000000-0000-0000-0000-000000000003";
  const mutasi = "00000000-0000-0000-0000-000000000004";
  await db.exec(`insert into siklus values ('${siklus}', null);
    insert into akun_dana(id,nama,aktif,deleted_at) values ('${kas}', 'Kas', true, null), ('${bank}', 'Bank', true, null);
    insert into cadangan_mutasi(id,siklus_id,tanggal,jenis,jumlah,saldo_sesudah)
      values ('${mutasi}','${siklus}',current_date,'masuk',100,100);
    insert into cadangan_lokasi(mutasi_id,akun_id,jumlah) values
      ('${mutasi}','${kas}',60),('${mutasi}','${bank}',40);`);
  await assert.rejects(() => db.exec(`update cadangan_lokasi set jumlah=61 where akun_id='${kas}'`));
  await db.exec(`select catat_penarikan_cadangan('${siklus}','${kas}',20,current_date,null,'uji',null)`);
  await assert.rejects(() => db.exec(`select catat_penarikan_cadangan('${siklus}','${kas}',41,current_date,null,'uji',null)`));
  const { rows } = await db.query("select sum(jumlah)::int as jumlah from kas_keluar");
  assert.equal(rows[0].jumlah, 20);
  await db.query("select simpan_nota_pembelian('[]','[]','[]',$1,'[]')", [JSON.stringify([
    { id: "00000000-0000-0000-0000-000000000005", siklus_id: siklus, tanggal: "2026-12-29",
      jenis: "keluar", jumlah: 10, saldo_sesudah: 70, akun_id: bank,
      pembelian_kelompok_id: "00000000-0000-0000-0000-000000000006" },
  ])]);
  const total = await db.query("select sum(jumlah)::int as jumlah from kas_keluar");
  assert.equal(total.rows[0].jumlah, 30);
  await db.exec(`select pindah_cadangan_antar_akun('${siklus}','${kas}','${bank}',10,current_date,null,'uji')`);
  const pindah = await db.query("select sum(jumlah)::int as jumlah from kas_masuk");
  assert.equal(pindah.rows[0].jumlah, 10);
  await db.exec(await readFile(new URL("../../supabase/migrations/0057_buku_dana_siklus.sql", import.meta.url), "utf8"));
  await db.exec(`select catat_alokasi_dana_siklus('${kas}','${siklus}',60,'Saldo awal',null);
    select catat_alokasi_dana_siklus('${bank}','${siklus}',40,'Saldo awal',null);
    select aktifkan_kontrol_dana_siklus();`);
  const siklusB = "00000000-0000-0000-0000-000000000007";
  await db.exec(`insert into siklus values ('${siklusB}',null);
    insert into kas_masuk(id,siklus_id,akun_id,jumlah,sumber)
      values(gen_random_uuid(),'${siklusB}','${kas}',50,'panen');`);
  await assert.rejects(() => db.exec(`insert into kas_keluar(id,siklus_id,akun_id,jumlah,tujuan)
    values(gen_random_uuid(),'${siklus}','${kas}',1,'operasional')`));
  await db.exec(`insert into kas_keluar(id,siklus_id,akun_id,jumlah,tujuan)
    values(gen_random_uuid(),'${siklusB}','${kas}',25,'operasional');`);
  await assert.rejects(() => db.exec(`insert into kas_keluar(id,siklus_id,akun_id,jumlah,tujuan)
    values(gen_random_uuid(),'${siklusB}','${kas}',26,'operasional')`));
  await db.exec(`select catat_penarikan_cadangan('${siklus}','${kas}',5,current_date,null,'uji',null);
    select pindah_cadangan_antar_akun('${siklus}','${bank}','${kas}',5,current_date,null,'uji');
    select catat_bayar_cadangan('${siklus}','${kas}',1,current_date,'talangan',null,'uji',null);`);
  const saldo = await db.query("select saldo, cadangan, tersedia from saldo_dana_siklus where akun_id=$1 and siklus_id=$2", [kas,siklus]);
  assert.equal(Number(saldo.rows[0].tersedia), 0);
  console.log("Migrasi dan alur cadangan lulus.");
} finally {
  await db.close();
}
