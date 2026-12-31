import { test } from "node:test";
import assert from "node:assert/strict";
import { konversiIsiKeSatuanStok } from "../src/operasional.ts";

test("isi kemasan berat dan volume dikonversi ke stok dasar", () => {
  assert.deepEqual(konversiIsiKeSatuanStok(50, "kg"), { isi: 50000, satuan: "gram" });
  assert.deepEqual(konversiIsiKeSatuanStok(2, "dag"), { isi: 20, satuan: "gram" });
  assert.deepEqual(konversiIsiKeSatuanStok(3, "hg"), { isi: 300, satuan: "gram" });
  assert.deepEqual(konversiIsiKeSatuanStok(1, "liter"), { isi: 1000, satuan: "ml" });
  assert.deepEqual(konversiIsiKeSatuanStok(2, "dl"), { isi: 200, satuan: "ml" });
  assert.deepEqual(konversiIsiKeSatuanStok(5, "cl"), { isi: 50, satuan: "ml" });
  assert.throws(() => konversiIsiKeSatuanStok(1, "dam"));
});
