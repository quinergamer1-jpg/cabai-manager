import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,"0")}`;
try {
  await db.exec(`
    create table siklus(id uuid primary key,aset_nilai bigint,kebutuhan_tunai bigint,kebutuhan_modal bigint,ditutup_at timestamptz);
    create table investor(id uuid primary key,siklus_id uuid,deleted_at timestamptz);
    create table pengguna(id uuid primary key);
    create function is_pengelola() returns boolean language sql as 'select true';
    create table akun_dana(id uuid primary key,aktif boolean,jenis text,deleted_at timestamptz);
    create table setoran(id uuid primary key,investor_id uuid,tahap smallint,tanggal date,jumlah bigint,cara_bayar text,akun_id uuid,bukti_ref text,created_by uuid);
    create table periode(id uuid primary key,siklus_id uuid,nomor int,tanggal date,kas_tersedia bigint,omzet bigint,biaya bigint,cadangan_masuk bigint,pengeluaran_cadangan bigint,pengembalian_modal bigint,laba_periode bigint,sisa_modal bigint,status text,alasan_tunda text,bukti_tunda_ref text);
    create table periode_bagian(periode_id uuid,pihak text,investor_id uuid,pembayaran bigint,bagian_laba bigint);
    create table petikan(id uuid primary key,siklus_id uuid,periode_id uuid);
    create table penjualan_piutang(id uuid primary key,siklus_id uuid,petikan_id uuid,jumlah bigint,status text,tanggal_bayar date);
    create table penjualan_piutang_pelunasan(id uuid primary key,piutang_id uuid,tanggal date,jumlah bigint,metode text,created_by uuid,deleted_at timestamptz);
    create table kas_masuk(id uuid primary key,siklus_id uuid,tanggal date,sumber text,referensi_id uuid,jumlah bigint,metode text,akun_id uuid,keterangan text,created_by uuid,deleted_at timestamptz);
    create table kas_keluar(id uuid primary key,siklus_id uuid,tanggal date,tujuan text,referensi_id uuid,jumlah bigint,metode text,akun_id uuid,keterangan text,created_by uuid,deleted_at timestamptz);
    create table pembayaran_investor(id uuid primary key,siklus_id uuid,investor_id uuid,jenis text,jumlah bigint,sumber text,metode text,akun_id uuid,tanggal date,created_by uuid,deleted_at timestamptz,kas_keluar_id uuid);
    create table pengeluaran(id uuid primary key,siklus_id uuid,periode_id uuid,total bigint,status_anggaran text,tanggal date,kategori text,barang_jasa text,kegiatan text,sumber_dana text,akun_id uuid,metode text,created_by uuid);
    create table cadangan_mutasi(id uuid,siklus_id uuid,jenis text,jumlah bigint);
    create view saldo_dana_siklus as select id akun_id, '${id(1)}'::uuid siklus_id,
      1000-coalesce((select sum(jumlah) from kas_keluar k where k.akun_id=a.id),0) tersedia, 0::bigint cadangan from akun_dana a;
    create function catat_bayar_cadangan(uuid,uuid,bigint,date,text,uuid,text,uuid) returns uuid language sql as 'select gen_random_uuid()';
  `);
  for (const file of ["0058_rekap_periode_terpadu.sql","0059_setoran_beberapa_akun.sql","0060_pembayaran_investor_terpadu.sql","0061_rekap_penerimaan_panen.sql","0062_pengeluaran_akun_campuran.sql","0063_kontribusi_non_tunai_rinci.sql"]) {
    await db.exec(await readFile(new URL(`../../supabase/migrations/${file}`,import.meta.url),"utf8"));
  }
  await db.exec(`insert into siklus values ('${id(1)}',200,800,1000,null);
    insert into investor values ('${id(2)}','${id(1)}',null);
    insert into akun_dana values ('${id(3)}',true,'kas',null),('${id(4)}',true,'bank',null);`);
  const bagian = JSON.stringify([{jumlah:300,metode:"tunai",akun_id:id(3)},{jumlah:500,metode:"transfer",akun_id:id(4)}]);
  await db.query("select catat_setoran_akun($1,$2,1::smallint,current_date,$3,null,null)",[id(5),id(2),bagian]);
  assert.equal(Number((await db.query("select sum(jumlah) n from setoran")).rows[0].n),800);
  await assert.rejects(() => db.query("select catat_setoran_akun($1,$2,1::smallint,current_date,$3,null,null)",[id(6),id(2),bagian]));
  await db.exec(`insert into petikan values ('${id(7)}','${id(1)}',null);
    insert into penjualan_piutang values ('${id(8)}','${id(1)}','${id(7)}',300,'belum',null);
    insert into kas_masuk(id,siklus_id,tanggal,sumber,referensi_id,jumlah,akun_id) values
      ('${id(9)}','${id(1)}',current_date,'penjualan_tunai','${id(7)}',500,'${id(3)}');`);
  await db.query("select catat_pelunasan_piutang_akun($1,current_date,$2,null)",[id(8),JSON.stringify([{jumlah:100,metode:"transfer",akun_id:id(4)}])]);
  assert.equal(Number((await db.query("select sum(jumlah) n from penerimaan_panen_tersedia")).rows[0].n),600);
  await assert.rejects(() => db.query("select catat_pelunasan_piutang_akun($1,current_date,$2,null)",[id(8),JSON.stringify([{jumlah:201,metode:"transfer",akun_id:id(4)}])]));
  const sumber = Object.fromEntries((await db.query("select id,jumlah from penerimaan_panen_tersedia")).rows.map(r => [r.id,Number(r.jumlah)]));
  await db.query("select simpan_rekap_periode_terpadu($1,$2,$3,$4,$5,1000,0,0,null)",[id(1),
    JSON.stringify({nomor:1,tanggal:"2027-01-01",kas_tersedia:600,omzet:600,biaya:0,cadangan_masuk:0,pengembalian_modal:600,laba_periode:0,sisa_modal:400}),
    JSON.stringify([{pihak:"aset",pembayaran:120,bagian_laba:0},{pihak:"investor",investor_id:id(2),pembayaran:480,bagian_laba:0}]),JSON.stringify(sumber),"{}"]);
  await db.query("select catat_pelunasan_piutang_akun($1,current_date,$2,null)",[id(8),JSON.stringify([{jumlah:200,metode:"tunai",akun_id:id(3)}])]);
  assert.equal(Number((await db.query("select sum(jumlah) n from penerimaan_panen_tersedia where periode_id is null")).rows[0].n),200);
  const bayar = JSON.stringify([{jumlah:300,sumber:"kas",metode:"tunai",akun_id:id(3)},{jumlah:180,sumber:"kas",metode:"transfer",akun_id:id(4)}]);
  await db.query("select bayar_investor_terpadu($1,$2,'modal',current_date,$3,null)",[id(1),id(2),bayar]);
  await assert.rejects(() => db.query("select bayar_investor_terpadu($1,$2,'modal',current_date,$3,null)",[id(1),id(2),bayar]));
  assert.equal(Number((await db.query("select sum(jumlah) n from pembayaran_investor")).rows[0].n),480);
  await db.query("select simpan_pengeluaran_akun($1)",[JSON.stringify([
    {id:id(11),siklus_id:id(1),tanggal:"2027-01-01",kategori:"lain",barang_jasa:"Ongkir",total:70,sumber_dana:"kas",akun_id:id(3),metode:"tunai",status_anggaran:"dalam_pagu"},
    {id:id(12),siklus_id:id(1),tanggal:"2027-01-01",kategori:"lain",barang_jasa:"Kopi",total:30,sumber_dana:"cadangan",akun_id:id(3),status_anggaran:"dalam_pagu"}
  ])]);
  assert.equal(Number((await db.query("select sum(total) n from pengeluaran")).rows[0].n),100);
  await db.exec(`insert into siklus values ('${id(10)}',0,1000,1000,null);`);
  const kontribusi=(await db.query("select catat_kontribusi_non_tunai($1,current_date,'mulsa','Mulsa petak 1',100,null,null,null) id",[id(10)])).rows[0].id;
  assert.equal(Number((await db.query("select aset_nilai from siklus where id=$1",[id(10)])).rows[0].aset_nilai),100);
  await assert.rejects(()=>db.query("select catat_kontribusi_non_tunai($1,current_date,'mulsa','Pembalik',-100,null,null,$2)",[id(10),kontribusi]).then(()=>db.query("select catat_kontribusi_non_tunai($1,current_date,'mulsa','Pembalik lagi',-100,null,null,$2)",[id(10),kontribusi])));
  console.log("Setoran/pelunasan/pembayaran multi-akun, pengeluaran kas-cadangan, dan rincian kontribusi lulus.");
} finally { await db.close(); }
