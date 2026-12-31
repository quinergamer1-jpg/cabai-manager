import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungSelisihSaldo } from "../src/rekonsiliasi.ts";

test("selisih saldo tetap sampai rupiah terakhir", () => {
  assert.equal(hitungSelisihSaldo(100000, 99000), -1000);
  assert.equal(hitungSelisihSaldo(100000, 100000), 0);
  assert.equal(hitungSelisihSaldo(100000, 100001), 1);
  assert.throws(() => hitungSelisihSaldo(100, 0.5));
});
