import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
try {
  await db.exec(`
    create table siklus(id int, nama text, status text, kebutuhan_modal bigint, aset_nilai bigint, kebutuhan_tunai bigint, created_at date);
    create table investor(id int, siklus_id int, deleted_at date);
    create table setoran(id int, investor_id int, jumlah bigint, akun_id int);
    create table petak(siklus_id int, luas_m2 numeric, deleted_at date);
    create table petikan(siklus_id int, omzet bigint, periode_id int);
    create table pengeluaran(siklus_id int, total bigint, status_anggaran text, periode_id int, sumber_dana text, akun_id int);
    create table pembelian(siklus_id int, total bigint, sumber_dana text, akun_id int, void_untuk_kelompok_id int);
    create table cadangan_mutasi(siklus_id int, jenis text, jumlah bigint, akun_id int);
    insert into siklus values (1,'Uji','berjalan',1000,200,800,current_date);
    insert into investor values (2,1,null);
    insert into setoran values (3,2,500,null);
    insert into petak values (1,10,null), (1,20,null);
    insert into pengeluaran values (1,20,'dalam_pagu',null,'kas',null), (1,30,'belum_disetujui',null,'kas',1);
  `);
  const sql = await readFile(new URL("../../docs/sql/cek_keuangan_simulasi.sql", import.meta.url), "utf8");
  const { rows } = await db.query(sql);
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].setoran_tercatat), 500);
  assert.equal(Number(rows[0].jumlah_petak), 2);
  assert.equal(Number(rows[0].biaya_disetujui), 20);
  assert.equal(Number(rows[0].biaya_menunggu), 30);
  console.log("Kueri ringkasan simulasi lulus.");
} finally { await db.close(); }
