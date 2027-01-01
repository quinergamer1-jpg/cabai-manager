import test from "node:test";
import assert from "node:assert/strict";
import { hitungBiayaPemakaianBerikutnya, ringkasStokProdukSiklus } from "../src/biayaProdukFifo.ts";

test("biaya tambahan mengikuti sisa lot pembelian", () => {
  const beli = [
    { produk_id: "a", tanggal: "2026-01-01", jumlah: 100, total: 1000 },
    { produk_id: "a", tanggal: "2026-01-02", jumlah: 100, total: 2000 },
  ];
  const pakai = [{ produk_id: "a", tanggal: "2026-01-03", jumlah_habis: 90 }];
  assert.equal(hitungBiayaPemakaianBerikutnya(beli, pakai, "a", 20, "2026-01-04"), 300);
  assert.equal(hitungBiayaPemakaianBerikutnya(beli, pakai, "b", 20, "2026-01-04"), null);
});

test("ringkasan stok memakai baris yang diberikan untuk satu siklus", () => {
  const rows = ringkasStokProdukSiklus(
    [
      { produk_id: "a", tanggal: "2027-01-01", jumlah: 100, total: 10000 },
      { produk_id: "b", tanggal: "2027-01-02", jumlah: 8, total: 4000 },
    ],
    [{ produk_id: "a", tanggal: "2027-01-03", jumlah_habis: 25 }],
  );
  assert.deepEqual(rows, [
    { produk_id: "a", masuk: 100, terpakai: 25, sisa: 75, biayaPembelian: 10000, estimasiNilaiSisa: 7500, nilaiSisaPasti: true },
    { produk_id: "b", masuk: 8, terpakai: 0, sisa: 8, biayaPembelian: 4000, estimasiNilaiSisa: 4000, nilaiSisaPasti: true },
  ]);
});

test("pembalik atau stok negatif tidak diberi nilai sisa pasti", () => {
  const [row] = ringkasStokProdukSiklus(
    [{ produk_id: "a", tanggal: "2027-01-01", jumlah: -5, total: -500 }],
    [],
  );
  assert.equal(row.sisa, 0);
  assert.equal(row.nilaiSisaPasti, false);
  assert.equal(row.estimasiNilaiSisa, 0);
});
