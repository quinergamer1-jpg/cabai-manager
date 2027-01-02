import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

try {
  await db.exec(`
    create function public.is_pengelola() returns boolean language sql as 'select true';
    create function public.tolak_ubah_ledger() returns trigger
    language plpgsql as $$ begin raise exception 'ledger hanya ditambah'; end; $$;
    create table public.pengguna(id uuid primary key);
    create table public.siklus(id uuid primary key, ditutup_at timestamptz);
    create table public.pekerja(id uuid primary key);
    create table public.akun_dana(id uuid primary key, nama text, jenis text, aktif boolean, deleted_at timestamptz);
    create table public.saldo_dana_siklus(akun_id uuid, siklus_id uuid, tersedia bigint);
    create table public.absensi(
      id uuid primary key, siklus_id uuid, pekerja_id uuid, tanggal date, kegiatan text,
      jumlah_hari numeric, upah bigint, terbayar bigint default 0, status_bayar text,
      slip_pembayaran_id uuid, dibayar_at timestamptz, ttd_pekerja text
    );
    create table public.slip_pembayaran(
      id uuid primary key default gen_random_uuid(), token_akses uuid not null default gen_random_uuid(),
      pekerja_id uuid not null, nama_pekerja text not null, siklus_id uuid,
      total_upah bigint not null, jumlah_catatan integer not null, rincian jsonb not null,
      metode_bayar text not null, sumber_dana text, status_ttd text default 'menunggu',
      ttd_pekerja text, ttd_pada timestamptz, created_by uuid, created_at timestamptz default now(),
      deleted_at timestamptz
    );
    create table public.pengeluaran(
      id uuid primary key, siklus_id uuid, total bigint, akun_id uuid,
      sumber_dana text, metode text, barang_jasa text
    );
    create function public.periksa_pemakaian_cadangan(uuid,uuid,bigint) returns void
    language plpgsql as $$ begin return; end; $$;
    create function public.simpan_pengeluaran_akun(p_baris jsonb) returns void
    language plpgsql as $$ begin
      insert into public.pengeluaran(id,siklus_id,total,akun_id,sumber_dana,metode,barang_jasa)
      select (x->>'id')::uuid,(x->>'siklus_id')::uuid,(x->>'total')::bigint,
        nullif(x->>'akun_id','')::uuid,x->>'sumber_dana',x->>'metode',x->>'barang_jasa'
      from jsonb_array_elements(p_baris) x;
    end; $$;
    insert into public.siklus values ('${id(1)}',null);
    insert into public.pekerja values ('${id(2)}');
    insert into public.pengguna values ('${id(10)}');
    insert into public.akun_dana values
      ('${id(3)}','Kas Tunai','kas',true,null),
      ('${id(4)}','Rekening Usaha','bank',true,null);
    insert into public.saldo_dana_siklus values
      ('${id(3)}','${id(1)}',15000),
      ('${id(4)}','${id(1)}',20000);
    insert into public.absensi(id,siklus_id,pekerja_id,tanggal,kegiatan,jumlah_hari,upah,terbayar,status_bayar)
    values ('${id(5)}','${id(1)}','${id(2)}','2027-01-03','Petik',1,25000,0,'belum'),
      ('${id(6)}','${id(1)}','${id(2)}','2027-01-04','Semprot',1,25000,0,'belum');
    create function public.publik_slip_by_token(p_token uuid) returns json
    language sql as 'select null::json';
  `);

  const migration = await readFile(
    new URL("../../supabase/migrations/0079_slip_upah_multi_akun.sql", import.meta.url),
    "utf8",
  );
  await db.exec(migration);

  const slip = {
    pekerja_id: id(2), nama_pekerja: "Pekerja Uji", siklus_id: id(1),
    total_upah: 25000, jumlah_catatan: 1, rincian: [{ absensi_id: id(5), dibayar: 25000 }],
    metode_bayar: "campuran", sumber_dana: "kas", created_by: id(10),
    bagian_pembayaran: [
      { jumlah: 10000, metode: "tunai", sumber_dana: "kas", akun_id: id(3) },
      { jumlah: 15000, metode: "transfer", sumber_dana: "kas", akun_id: id(4) },
    ],
  };
  const biaya = [
    { id: id(11), siklus_id: id(1), total: 10000, akun_id: id(3), sumber_dana: "kas", metode: "tunai", barang_jasa: "Upah Pekerja Uji" },
    { id: id(12), siklus_id: id(1), total: 15000, akun_id: id(4), sumber_dana: "kas", metode: "transfer", barang_jasa: "Upah Pekerja Uji" },
  ];
  const saved = await db.query(
    "select * from public.bayar_upah_terpadu($1,$2,$3)",
    [JSON.stringify(slip), JSON.stringify([{ absensi_id: id(5), dibayar: 25000 }]), JSON.stringify(biaya)],
  );
  assert.ok(saved.rows[0].token_akses);
  assert.equal(Number((await db.query("select sum(jumlah) n from public.slip_pembayaran_bagian")).rows[0].n), 25000);
  assert.deepEqual((await db.query("select akun_id,jumlah,metode from public.slip_pembayaran_bagian order by jumlah")).rows, [
    { akun_id: id(3), jumlah: 10000, metode: "tunai" },
    { akun_id: id(4), jumlah: 15000, metode: "transfer" },
  ]);
  assert.equal(Number((await db.query("select terbayar from public.absensi where id=$1", [id(5)])).rows[0].terbayar), 25000);
  const publik = (await db.query("select public.publik_slip_by_token($1) data", [saved.rows[0].token_akses])).rows[0].data;
  assert.equal(publik.metode_bayar, "campuran");
  assert.deepEqual(publik.pembayaran.map((x) => [x.metode, x.akun, Number(x.jumlah)]), [
    ["tunai", "Kas Tunai", 10000],
    ["transfer", "Rekening Usaha", 15000],
  ]);

  const slipCadangan = {
    ...slip, total_upah: 5000, jumlah_catatan: 1,
    rincian: [{ absensi_id: id(6), dibayar: 5000 }],
    bagian_pembayaran: [{ jumlah: 5000, metode: null, sumber_dana: "cadangan", akun_id: id(3) }],
  };
  const cadangan = await db.query("select * from public.bayar_upah_terpadu($1,$2,$3)", [
    JSON.stringify(slipCadangan),
    JSON.stringify([{ absensi_id: id(6), dibayar: 5000 }]),
    JSON.stringify([{ id: id(14), siklus_id: id(1), total: 5000, akun_id: id(3), sumber_dana: "cadangan", metode: null, barang_jasa: "Upah dari cadangan" }]),
  ]);
  const publikCadangan = (await db.query("select public.publik_slip_by_token($1) data", [cadangan.rows[0].token_akses])).rows[0].data;
  assert.equal(publikCadangan.metode_bayar, "cadangan");
  assert.deepEqual(publikCadangan.pembayaran.map((x) => [x.sumber_dana, x.metode, Number(x.jumlah)]), [["cadangan", null, 5000]]);

  const sebelum = Number((await db.query("select count(*) n from public.slip_pembayaran")).rows[0].n);
  await assert.rejects(() => db.query(
    "select * from public.bayar_upah_terpadu($1,$2,$3)",
    [
      JSON.stringify({ ...slip, total_upah: 21000, rincian: [{ absensi_id: id(6), dibayar: 21000 }], bagian_pembayaran: [{ jumlah: 21000, metode: "transfer", sumber_dana: "kas", akun_id: id(4) }] }),
      JSON.stringify([{ absensi_id: id(6), dibayar: 21000 }]),
      JSON.stringify([{ id: id(13), siklus_id: id(1), total: 21000, akun_id: id(4), sumber_dana: "kas", metode: "transfer", barang_jasa: "Upah Pekerja Uji" }]),
    ],
  ));
  assert.equal(Number((await db.query("select count(*) n from public.slip_pembayaran")).rows[0].n), sebelum);
  assert.equal(Number((await db.query("select terbayar from public.absensi where id=$1", [id(6)])).rows[0].terbayar), 5000);

  console.log("Slip upah multi-akun menyimpan rincian dan menolak transaksi yang melampaui saldo siklus secara atomik.");
} finally {
  await db.close();
}
