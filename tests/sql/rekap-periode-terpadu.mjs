import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,"0")}`;
try {
  await db.exec(`
    create table siklus(id uuid primary key, aset_nilai bigint, ditutup_at timestamptz);
    create table investor(id uuid primary key,siklus_id uuid,deleted_at timestamptz);
    create table setoran(id uuid primary key,investor_id uuid,jumlah bigint);
    create table periode(id uuid primary key,siklus_id uuid,nomor int,tanggal date,kas_tersedia bigint,
      omzet bigint,biaya bigint,cadangan_masuk bigint,pengeluaran_cadangan bigint,pengembalian_modal bigint,
      laba_periode bigint,sisa_modal bigint,status text,alasan_tunda text,bukti_tunda_ref text,unique(siklus_id,nomor));
    create table periode_bagian(periode_id uuid references periode(id),pihak text check(pihak <> 'gagal'),investor_id uuid,pembayaran bigint,bagian_laba bigint);
    create table petikan(id uuid primary key,siklus_id uuid,periode_id uuid,omzet bigint);
    create table pengeluaran(id uuid primary key,siklus_id uuid,periode_id uuid,total bigint,status_anggaran text);
    create table cadangan_mutasi(id uuid primary key,siklus_id uuid,periode_id uuid,tanggal date,jenis text,jumlah bigint,
      akun_id uuid,saldo_sesudah bigint,keterangan text);
    create table talangan(id uuid primary key,siklus_id uuid,jumlah bigint,status text,tanggal_lunas date);
    create table akun_dana(id uuid primary key,aktif boolean,jenis text,deleted_at timestamptz);
    create table kas_keluar(id uuid primary key,siklus_id uuid,tanggal date,tujuan text,referensi_id uuid,
      jumlah bigint,metode text,akun_id uuid,keterangan text,created_by uuid,deleted_at timestamptz);
    create table saldo_dana_siklus(akun_id uuid,siklus_id uuid,tersedia bigint,cadangan bigint);
    create function catat_bayar_cadangan(uuid,uuid,bigint,date,text,uuid,text,uuid) returns void language plpgsql as $$ begin raise exception 'uji'; end $$;
  `);
  await db.exec(await readFile(new URL("../../supabase/migrations/0058_rekap_periode_terpadu.sql", import.meta.url),"utf8"));
  await db.exec(`insert into siklus values ('${id(1)}',200,null);
    insert into investor values ('${id(2)}','${id(1)}',null);
    insert into setoran values ('${id(3)}','${id(2)}',800);
    insert into petikan values ('${id(4)}','${id(1)}',null,100);
    insert into pengeluaran values ('${id(5)}','${id(1)}',null,10,'belum_disetujui');`);
  const per = {nomor:1,tanggal:"2027-01-01",kas_tersedia:100,omzet:100,biaya:0,cadangan_masuk:0,
    pengembalian_modal:100,laba_periode:0,sisa_modal:900};
  const args = [id(1),JSON.stringify(per),JSON.stringify([{pihak:"aset",pembayaran:20,bagian_laba:0},
    {pihak:"investor",investor_id:id(2),pembayaran:80,bagian_laba:0}]),JSON.stringify({[id(4)]:100}),"{}",1000,0,0,null];
  await assert.rejects(() => db.query("select simpan_rekap_periode_terpadu($1,$2,$3,$4,$5,$6,$7,$8,$9)",args.map((v,i)=>i===6?1:v)));
  assert.equal(Number((await db.query("select count(*) n from periode")).rows[0].n),0);
  const gagal = [...args];
  gagal[2] = JSON.stringify([{pihak:"gagal",pembayaran:100,bagian_laba:0}]);
  await assert.rejects(() => db.query("select simpan_rekap_periode_terpadu($1,$2,$3,$4,$5,$6,$7,$8,$9)",gagal));
  assert.equal(Number((await db.query("select count(*) n from periode")).rows[0].n),0);
  await db.query("select simpan_rekap_periode_terpadu($1,$2,$3,$4,$5,$6,$7,$8,$9)",args);
  assert.equal(Number((await db.query("select count(*) n from pengeluaran where periode_id is null")).rows[0].n),1);
  await assert.rejects(() => db.query("select simpan_rekap_periode_terpadu($1,$2,$3,$4,$5,$6,$7,$8,$9)",args));
  await db.exec(`insert into talangan values ('${id(6)}','${id(1)}',50,'belum_lunas',null);
    insert into akun_dana values ('${id(7)}',true,'kas',null);
    insert into saldo_dana_siklus values ('${id(7)}','${id(1)}',100,0);`);
  await assert.rejects(() => db.query("select bayar_talangan_terpadu($1,current_date,$2,null)",[id(6),JSON.stringify([
    {jumlah:30,akun_id:id(7),sumber:"kas",metode:"tunai"}, {jumlah:30,akun_id:id(7),sumber:"kas",metode:"tunai"}]) ]));
  assert.equal(Number((await db.query("select count(*) n from kas_keluar")).rows[0].n),0);
  await db.query("select bayar_talangan_terpadu($1,current_date,$2,null)",[id(6),JSON.stringify([{jumlah:50,akun_id:id(7),sumber:"kas",metode:"tunai"}])]);
  assert.equal((await db.query("select status from talangan")).rows[0].status,"lunas");
  await assert.rejects(() => db.query("select bayar_talangan_terpadu($1,current_date,$2,null)",[id(6),"[]"]));
  console.log("Rekap dan pembayaran talangan terpadu lulus.");
} finally { await db.close(); }
