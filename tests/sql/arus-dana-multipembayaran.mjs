import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,"0")}`;
try {
  await db.exec(`
    create table siklus(id uuid primary key,aset_nilai bigint,kebutuhan_tunai bigint,kebutuhan_modal bigint,ditutup_at timestamptz,status text default 'berjalan',ditutup_oleh uuid,stok_akhir_keputusan text,stok_akhir_estimasi bigint,stok_akhir_nilai bigint,stok_akhir_harga_jual bigint);
    create table investor(id uuid primary key,siklus_id uuid,deleted_at timestamptz);
    create table pengguna(id uuid primary key);
    create table audit_log(id bigint generated always as identity primary key,tabel text,record_id uuid,aksi text check(aksi in ('create','update','soft_delete','kunci','ganti_peran','koreksi')),sebelum jsonb,sesudah jsonb,oleh uuid,waktu timestamptz default now());
    create function is_pengelola() returns boolean language sql as 'select true';
    create table akun_dana(id uuid primary key,nama text,aktif boolean,jenis text,saldo_awal bigint default 1000,deleted_at timestamptz);
    create table setoran(id uuid primary key,investor_id uuid,tahap smallint,tanggal date,jumlah bigint,cara_bayar text,akun_id uuid,bukti_ref text,created_by uuid);
    create table periode(id uuid primary key,siklus_id uuid,nomor int,tanggal date,kas_tersedia bigint,omzet bigint,biaya bigint,cadangan_masuk bigint,pengeluaran_cadangan bigint,pengembalian_modal bigint,laba_periode bigint,sisa_modal bigint,status text,alasan_tunda text,bukti_tunda_ref text);
    create table periode_bagian(id uuid primary key default gen_random_uuid(),periode_id uuid,pihak text,investor_id uuid,pembayaran bigint,bagian_laba bigint);
    create table petikan(id uuid primary key,siklus_id uuid,petak_id uuid,tanggal date,kg numeric,grade text,harga_per_kg bigint,omzet bigint generated always as (round(kg*harga_per_kg)::bigint) stored,pembeli text,periode_id uuid,created_by uuid);
    create table penjualan_piutang(id uuid primary key,siklus_id uuid,petikan_id uuid,pembeli text,jumlah bigint,jatuh_tempo date,status text,tanggal_bayar date);
    create table penjualan_piutang_pelunasan(id uuid primary key,piutang_id uuid,tanggal date,jumlah bigint,metode text,created_by uuid,deleted_at timestamptz);
    create table kas_masuk(id uuid primary key,siklus_id uuid,tanggal date,sumber text,referensi_id uuid,jumlah bigint,metode text,akun_id uuid,keterangan text,created_by uuid,deleted_at timestamptz);
    create table kas_keluar(id uuid primary key,siklus_id uuid,tanggal date,tujuan text,referensi_id uuid,jumlah bigint,metode text,akun_id uuid,keterangan text,created_by uuid,deleted_at timestamptz);
    create table pembayaran_investor(id uuid primary key,siklus_id uuid,investor_id uuid,jenis text,jumlah bigint,sumber text,metode text,akun_id uuid,tanggal date,created_by uuid,deleted_at timestamptz,kas_keluar_id uuid);
    create table pengeluaran(id uuid primary key,siklus_id uuid,periode_id uuid,total bigint,status_anggaran text,tanggal date,kategori text,barang_jasa text,kegiatan text,sumber_dana text,akun_id uuid,metode text,created_by uuid);
    create table cadangan_mutasi(id uuid,siklus_id uuid,tanggal date,jenis text,jumlah bigint,saldo_sesudah bigint,akun_id uuid,keterangan text,created_by uuid);
    create table utang(id uuid primary key,siklus_id uuid,tanggal date,pihak text,jenis text,barang_jasa text,jumlah bigint,keterangan text,referensi_tabel text,referensi_id uuid,status text,tanggal_lunas date,created_by uuid,terbayar bigint default 0,deleted_at timestamptz);
    create table utang_pelunasan(id uuid primary key,utang_id uuid,siklus_id uuid,tanggal date,jumlah bigint,metode text,akun_id uuid,keterangan text,created_by uuid,deleted_at timestamptz);
    create table penutupan(id uuid primary key,siklus_id uuid unique,oleh uuid,total_modal bigint default 0,total_beli bigint default 0,total_keluar bigint default 0,total_omzet bigint default 0,total_kg numeric default 0,saldo_cadangan bigint default 0,cadangan_untuk_modal bigint default 0,cadangan_sisa bigint default 0,sisa_modal_sebelum bigint default 0,sisa_modal_akhir bigint default 0,stok_keputusan text,stok_estimasi bigint,stok_nilai bigint,stok_untuk_modal bigint default 0,stok_untuk_laba bigint default 0,total_laba_periode bigint default 0,laba_bersih bigint default 0,hak_investor_total bigint default 0,hak_pengelola_total bigint default 0,keputusan_piutang text,keputusan_upah text,keputusan_talangan text);
    create table penutupan_porsi(id uuid primary key default gen_random_uuid(),penutupan_id uuid,investor_id uuid,investor_nama text,setoran bigint default 0,kontribusi_non_tunai bigint default 0,porsi_bps int default 0,hak_anda bigint default 0,hak_modal bigint,hak_laba bigint,modal_kembali bigint,bagian_laba bigint,modal_terbayar bigint default 0,laba_terbayar bigint default 0);
    create table penutupan_aset_pengelola(id uuid primary key default gen_random_uuid(),penutupan_id uuid,siklus_id uuid,modal_non_tunai bigint,hak_modal bigint,bagian_laba bigint);
    create table pembayaran_pengelola(id uuid primary key,siklus_id uuid,pihak text,jenis text,jumlah bigint,sumber text,metode text,akun_id uuid,tanggal date,periode_id uuid,penutupan_id uuid,kas_keluar_id uuid,keterangan text,created_by uuid,created_at timestamptz default now());
    create table absensi(id uuid primary key,siklus_id uuid,pekerja_id uuid,petak_id uuid,petikan_id uuid,jenis_kegiatan text,kg_pekerja numeric,tanggal date,kegiatan text,jumlah_hari numeric check(jumlah_hari>0),upah bigint,status_bayar text,created_by uuid);
    create view saldo_akun_siklus as select id akun_id,1000::bigint saldo_fisik from akun_dana;
    create function periksa_pemakaian_cadangan(uuid,uuid,bigint) returns void language sql as 'select';
    create view saldo_dana_siklus as select id akun_id, '${id(1)}'::uuid siklus_id,
      1000-coalesce((select sum(jumlah) from kas_keluar k where k.akun_id=a.id),0) tersedia, 500::bigint cadangan from akun_dana a;
    create function catat_bayar_cadangan(uuid,uuid,bigint,date,text,uuid,text,uuid) returns uuid language sql as 'select gen_random_uuid()';
  `);
  for (const file of ["0058_rekap_periode_terpadu.sql","0059_setoran_beberapa_akun.sql","0060_pembayaran_investor_terpadu.sql","0061_rekap_penerimaan_panen.sql","0062_pengeluaran_akun_campuran.sql","0063_kontribusi_non_tunai_rinci.sql","0065_pelunasan_utang_terpadu.sql","0066_pembayaran_penutupan_terpadu.sql","0067_petikan_terpadu.sql","0068_pembayaran_pihak_pengelola.sql","0069_kontribusi_non_tunai_pemilik.sql","0070_penutupan_siklus_atomik.sql","0071_biaya_langsung_petikan.sql"]) {
    await db.exec(await readFile(new URL(`../../supabase/migrations/${file}`,import.meta.url),"utf8"));
  }
  await db.exec(`insert into siklus values ('${id(1)}',200,800,1000,null);
    insert into investor values ('${id(2)}','${id(1)}',null);
    insert into akun_dana(id,aktif,jenis) values ('${id(3)}',true,'kas'),('${id(4)}',true,'bank');`);
  const bagian = JSON.stringify([{jumlah:300,metode:"tunai",akun_id:id(3)},{jumlah:500,metode:"transfer",akun_id:id(4)}]);
  await db.query("select catat_setoran_akun($1,$2,1::smallint,current_date,$3,null,null)",[id(5),id(2),bagian]);
  assert.equal(Number((await db.query("select sum(jumlah) n from setoran")).rows[0].n),800);
  await assert.rejects(() => db.query("select catat_setoran_akun($1,$2,1::smallint,current_date,$3,null,null)",[id(6),id(2),bagian]));
  await db.exec(`insert into petikan(id,siklus_id) values ('${id(7)}','${id(1)}');
    insert into penjualan_piutang(id,siklus_id,petikan_id,pembeli,jumlah,status) values ('${id(8)}','${id(1)}','${id(7)}','Pembeli',300,'belum');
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
  await db.exec(`insert into utang(id,siklus_id,pihak,jenis,barang_jasa,jumlah,status) values
    ('${id(13)}','${id(1)}','Toko A','pembelian','Pupuk',400,'belum_lunas');`);
  const cicilan=JSON.stringify([{jumlah:100,metode:"tunai",akun_id:id(3),sumber:"kas"},{jumlah:100,metode:"transfer",akun_id:id(4),sumber:"kas"}]);
  await db.query("select catat_pelunasan_utang_terpadu($1,current_date,$2,0,null)",[id(13),cicilan]);
  assert.equal(Number((await db.query("select sum(jumlah) n from utang_pelunasan where utang_id=$1",[id(13)])).rows[0].n),200);
  await db.exec(`insert into penutupan(id,siklus_id) values ('${id(14)}','${id(1)}');
    insert into penutupan_porsi(id,penutupan_id,investor_nama,hak_modal,hak_laba,modal_kembali,bagian_laba)
      values ('${id(15)}','${id(14)}','Investor',500,200,0,0);`);
  const bayarTutup=JSON.stringify([{jenis:"modal",jumlah:200,akun_id:id(3),metode:"tunai",sumber:"kas"},{jenis:"laba",jumlah:100,akun_id:id(4),metode:"transfer",sumber:"kas"}]);
  await db.query("select bayar_penutupan_terpadu($1,current_date,$2,null)",[id(15),bayarTutup]);
  assert.deepEqual((await db.query("select modal_terbayar,laba_terbayar from penutupan_porsi where id=$1",[id(15)])).rows[0],{modal_terbayar:200,laba_terbayar:100});
  await db.query("select bayar_penutupan_terpadu($1,current_date,$2,null)",[id(15),JSON.stringify([
    {jenis:"modal",jumlah:20,akun_id:id(4),metode:"cadangan",sumber:"cadangan"},
    {jenis:"laba",jumlah:10,akun_id:id(4),metode:"cadangan",sumber:"cadangan"}
  ])]);
  assert.deepEqual((await db.query("select modal_terbayar,laba_terbayar from penutupan_porsi where id=$1",[id(15)])).rows[0],{modal_terbayar:220,laba_terbayar:110});
  await assert.rejects(()=>db.query("select bayar_penutupan_terpadu($1,current_date,$2,null)",[id(15),JSON.stringify([{jenis:"modal",jumlah:301,akun_id:id(3),metode:"tunai",sumber:"kas"}])]));
  await db.exec(`insert into periode(id,siklus_id,nomor,tanggal,status) values ('${id(29)}','${id(1)}',2,current_date,'draft');
    insert into periode_bagian(id,periode_id,pihak,pembayaran,bagian_laba) values
      ('${id(30)}','${id(29)}','Aset Pengelola',100,40),('${id(31)}','${id(29)}','pengelola',0,60);`);
  await db.query("select bayar_pihak_pengelola_terpadu($1,'aset_pengelola','modal',current_date,$2,$3,null,null)",[
    id(1),JSON.stringify([{jenis:"modal",jumlah:100,sumber:"kas",metode:"transfer",akun_id:id(4)}]),id(29)]);
  await db.query("select bayar_pihak_pengelola_terpadu($1,'pengelola','laba',current_date,$2,$3,null,null)",[
    id(1),JSON.stringify([{jenis:"laba",jumlah:30,sumber:"kas",metode:"tunai",akun_id:id(3)}]),id(29)]);
  assert.equal(Number((await db.query("select sum(jumlah) n from pembayaran_pengelola where periode_id=$1",[id(29)])).rows[0].n),130);
  const panen = JSON.stringify([{id:id(16),siklus_id:id(1),petak_id:id(20),tanggal:"2027-01-02",kg:5,grade:"A",harga_per_kg:100,pembeli:"Toko",created_by:null}]);
  const terima = JSON.stringify([{id:id(17),jumlah:300,akun_id:id(3),metode:"tunai"}]);
  const biaya = JSON.stringify([{id:id(18),siklus_id:id(1),petikan_id:id(16),tanggal:"2027-01-02",kategori:"lain",barang_jasa:"Sortir",total:50,sumber_dana:"kas",akun_id:id(3),metode:"tunai",status_anggaran:"dalam_pagu"}]);
  const absensi = JSON.stringify([{id:id(19),siklus_id:id(1),pekerja_id:id(21),petak_id:id(20),petikan_id:id(16),jenis_kegiatan:"petik",kg_pekerja:5,tanggal:"2027-01-02",kegiatan:"Petik",jumlah_hari:0.5,upah:50,status_bayar:"lunas"}]);
  await db.query("select simpan_petikan_terpadu($1,$2,null,$3,$4,null,$5)",[panen,terima,JSON.stringify({jumlah:0}),biaya,absensi]);
  assert.equal(Number((await db.query("select sum(omzet) n from petikan where id=$1",[id(16)])).rows[0].n),500);
  assert.equal(Number((await db.query("select sum(jumlah) n from penjualan_piutang where petikan_id=$1",[id(16)])).rows[0].n),200);
  const panenHutang=JSON.stringify([{...JSON.parse(panen)[0],id:id(26)}]);
  await db.query("select simpan_petikan_terpadu($1,'[]',null,$2,'[]',$3,'[]')",[
    panenHutang,JSON.stringify({id:id(27),jumlah:5,akun_id:id(3)}),
    JSON.stringify({id:id(28),pihak:"Penyortir",jenis:"jasa",barang_jasa:"Sortir panen",jumlah:20,keterangan:"Belum dibayar"})
  ]);
  assert.equal(Number((await db.query("select total n from pengeluaran where id=$1",[id(27)])).rows[0].n),5);
  assert.equal((await db.query("select petikan_id from pengeluaran where id=$1",[id(18)])).rows[0].petikan_id,id(16));
  assert.equal(Number((await db.query("select jumlah n from utang where id=$1",[id(28)])).rows[0].n),20);
  const panenGagal = JSON.stringify([{...JSON.parse(panen)[0],id:id(22)}]);
  const absensiGagal = JSON.stringify([{...JSON.parse(absensi)[0],id:id(23),petikan_id:id(22),jumlah_hari:0}]);
  const terimaGagal = JSON.stringify([{...JSON.parse(terima)[0],id:id(24)}]);
  const biayaGagal = JSON.stringify([{...JSON.parse(biaya)[0],id:id(25)}]);
  await assert.rejects(()=>db.query("select simpan_petikan_terpadu($1,$2,null,$3,$4,null,$5)",[panenGagal,terimaGagal,JSON.stringify({jumlah:0}),biayaGagal,absensiGagal]));
  assert.equal(Number((await db.query("select count(*) n from petikan where id=$1",[id(22)])).rows[0].n),0);
  assert.equal(Number((await db.query("select count(*) n from kas_masuk where referensi_id=$1",[id(22)])).rows[0].n),0);
  assert.equal(Number((await db.query("select count(*) n from pengeluaran where id=$1",[id(25)])).rows[0].n),0);
  await db.exec(`update siklus set ditutup_at=now() where id='${id(1)}';
    update penutupan set hak_pengelola_total=300 where id='${id(14)}';
    insert into penutupan_aset_pengelola values ('${id(32)}','${id(14)}','${id(1)}',400,400,100);`);
  await db.query("select bayar_pihak_pengelola_terpadu($1,'pengelola','laba',current_date,$2,null,$3,null)",[
    id(1),JSON.stringify([{jenis:"laba",jumlah:270,sumber:"kas",metode:"tunai",akun_id:id(3)}]),id(14)]);
  await db.query("select bayar_pihak_pengelola_terpadu($1,'aset_pengelola','modal',current_date,$2,null,$3,null)",[
    id(1),JSON.stringify([{jenis:"modal",jumlah:150,sumber:"kas",metode:"transfer",akun_id:id(4)}]),id(14)]);
  await db.query("select bayar_pihak_pengelola_terpadu($1,'aset_pengelola','gabungan',current_date,$2,null,$3,null)",[
    id(1),JSON.stringify([
      {jenis:"modal",jumlah:40,sumber:"kas",metode:"tunai",akun_id:id(3)},
      {jenis:"laba",jumlah:30,sumber:"cadangan",metode:"cadangan",akun_id:id(4)}
    ]),id(14)]);
  assert.equal(Number((await db.query("select sum(jumlah) n from pembayaran_pengelola where penutupan_id=$1 and pihak='aset_pengelola'",[id(14)])).rows[0].n),220);
  await assert.rejects(()=>db.query("select bayar_pihak_pengelola_terpadu($1,'pengelola','laba',current_date,$2,null,$3,null)",[
    id(1),JSON.stringify([{jenis:"laba",jumlah:1,sumber:"kas",metode:"tunai",akun_id:id(3)}]),id(14)]));
  assert.equal((await db.query("select status from utang where id=$1",[id(13)])).rows[0].status,"belum_lunas");
  await assert.rejects(()=>db.query("select catat_pelunasan_utang_terpadu($1,current_date,$2,0,null)",[id(13),JSON.stringify([{jumlah:300,metode:"tunai",akun_id:id(3),sumber:"kas"}])]));
  assert.equal(Number((await db.query("select sum(jumlah) n from utang_pelunasan where utang_id=$1",[id(13)])).rows[0].n),200);
  await db.exec(`insert into siklus values ('${id(10)}',0,1000,1000,null);`);
  await db.exec(`insert into investor values ('${id(11)}','${id(10)}',null);`);
  const kontribusi=(await db.query("select catat_kontribusi_non_tunai_berpihak($1,current_date,'mulsa','Mulsa investor',100,null,null,null,$2) id",[id(10),id(11)])).rows[0].id;
  assert.equal(Number((await db.query("select aset_nilai from siklus where id=$1",[id(10)])).rows[0].aset_nilai),100);
  assert.equal((await db.query("select investor_id from kontribusi_non_tunai where id=$1",[kontribusi])).rows[0].investor_id,id(11));
  await db.query("select catat_kontribusi_non_tunai_berpihak($1,current_date,'mulsa','Pembalik',-100,null,null,$2,$3)",[id(10),kontribusi,id(11)]);
  assert.equal(Number((await db.query("select aset_nilai from siklus where id=$1",[id(10)])).rows[0].aset_nilai),0);
  await assert.rejects(()=>db.query("select catat_kontribusi_non_tunai_berpihak($1,current_date,'mulsa','Pembalik lagi',-100,null,null,$2,$3)",[id(10),kontribusi,id(11)]));

  await db.exec(`insert into siklus values ('${id(40)}',100,100,1000,null); insert into investor values ('${id(41)}','${id(40)}',null);`);
  await db.query("select catat_kontribusi_non_tunai_berpihak($1,current_date,'aset','Aset investor',200,null,null,null,$2)",[id(40),id(41)]);
  await db.query("select catat_kontribusi_non_tunai_berpihak($1,current_date,'aset','Aset pengelola',100,null,null,null,null)",[id(40)]);
  await db.exec(`update investor set deleted_at=now() where id='${id(41)}';`);
  const payload={total_modal:0,total_beli:0,total_keluar:0,total_omzet:0,total_kg:0,saldo_cadangan:0,cadangan_untuk_modal:0,cadangan_sisa:0,sisa_modal_sebelum:0,sisa_modal_akhir:0,stok_keputusan:"pakai_berikut",stok_untuk_modal:0,stok_untuk_laba:0,total_laba_periode:0,laba_bersih:0,hak_investor_total:0,hak_pengelola_total:0,keputusan_piutang:"selesai",keputusan_upah:"selesai",keputusan_talangan:"selesai"};
  const closeId=(await db.query("select tutup_siklus_terpadu($1,$2,$3,$4,$5,$6) id",[id(40),JSON.stringify(payload),JSON.stringify([{investor_id:id(41),investor_nama:"Investor",setoran:0,kontribusi_non_tunai:200,porsi_bps:6667,hak_anda:0,hak_modal:0,hak_laba:0,modal_kembali:0,bagian_laba:0}]),JSON.stringify({modal_non_tunai:100,hak_modal:0,bagian_laba:0}),"[]",null])).rows[0].id;
  assert.equal((await db.query("select investor_id,kontribusi_non_tunai from penutupan_porsi where penutupan_id=$1",[closeId])).rows[0].kontribusi_non_tunai,200);
  assert.equal((await db.query("select status from siklus where id=$1",[id(40)])).rows[0].status,"ditutup");
  assert.equal((await db.query("select aksi from audit_log where record_id=$1",[id(40)])).rows[0].aksi,"kunci");
  await assert.rejects(()=>db.query("select tutup_siklus_terpadu($1,$2,'[]',null,'[]',null)",[id(40),JSON.stringify(payload)]));
  assert.equal(Number((await db.query("select count(*) n from penutupan where siklus_id=$1",[id(40)])).rows[0].n),1);
  console.log("Setoran/pelunasan/pembayaran multi-akun, pengeluaran kas-cadangan, kepemilikan aset, dan penutupan atomik lulus.");
} finally { await db.close(); }
