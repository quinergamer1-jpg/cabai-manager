import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungSisaHakModal, hitungCadanganRekap } from "../src/rekapModal.ts";

test("modal yang belum disetor tidak menjadi hak pengembalian", () => {
  assert.equal(hitungSisaHakModal(700, 200), 500);
  assert.equal(hitungSisaHakModal(700, 700), 0);
});
test("cadangan mengikuti pengaturan sebelum dan sesudah modal", () => {
  assert.equal(hitungCadanganRekap(1000, 7000, 1000, 0, 10, 1000), 700);
  assert.equal(hitungCadanganRekap(1000, 7000, 1000, 800, 0, 1000), 200);
  assert.equal(hitungCadanganRekap(1000, 7000, 2000, 0, 0, 250), 250);
  assert.equal(hitungCadanganRekap(1000, 7000, 2000, 0, 0, null), 700);
});
