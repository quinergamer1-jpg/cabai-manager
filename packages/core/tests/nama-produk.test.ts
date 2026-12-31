import test from "node:test";
import assert from "node:assert/strict";
import { normalisasiNamaProduk } from "../src/namaProduk.ts";

test("nama produk pada input banyak baris dibandingkan secara konsisten", () => {
  assert.equal(normalisasiNamaProduk("  Amistar   Top "), "amistar top");
  assert.equal(normalisasiNamaProduk("AMISTAR TOP"), normalisasiNamaProduk("Amistar Top"));
  assert.notEqual(normalisasiNamaProduk("Amistar"), normalisasiNamaProduk("Amistar Top"));
});
