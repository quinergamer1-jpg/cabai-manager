import test from "node:test";
import assert from "node:assert/strict";
import { hitungBiayaPemakaianBerikutnya } from "../src/biayaProdukFifo.ts";

test("biaya tambahan mengikuti sisa lot pembelian", () => {
  const beli = [
    { produk_id: "a", tanggal: "2026-01-01", jumlah: 100, total: 1000 },
    { produk_id: "a", tanggal: "2026-01-02", jumlah: 100, total: 2000 },
  ];
  const pakai = [{ produk_id: "a", tanggal: "2026-01-03", jumlah_habis: 90 }];
  assert.equal(hitungBiayaPemakaianBerikutnya(beli, pakai, "a", 20, "2026-01-04"), 300);
  assert.equal(hitungBiayaPemakaianBerikutnya(beli, pakai, "b", 20, "2026-01-04"), null);
});
