import { test } from "node:test";
import assert from "node:assert/strict";
import { bagiPembayaran } from "../src/pembayaranBagian.ts";

test("pembayaran beberapa akun dialokasikan ke beberapa biaya tanpa selisih", () => {
  assert.deepEqual(bagiPembayaran([600, 400], [700, 300]), [[600, 0], [100, 300]]);
  assert.throws(() => bagiPembayaran([600, 400], [999]));
  assert.throws(() => bagiPembayaran([1.5], [1.5]));
});
