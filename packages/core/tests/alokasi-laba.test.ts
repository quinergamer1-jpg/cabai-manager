import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungAlokasiLaba } from "../src/alokasiLaba.ts";

test("aset dan investor berbagi 40% berdasarkan modal aktual", () => {
  assert.deepEqual(hitungAlokasiLaba(1000000, [2000000, 6000000, 2000000]),
    { pemilik: [80000, 240000, 80000], pengelola: 600000 });
});
test("pembulatan tetap menghabiskan seluruh laba", () => {
  const h = hitungAlokasiLaba(8, [1, 1, 1]);
  assert.equal(h.pemilik.reduce((a, b) => a + b, h.pengelola), 8);
  assert.throws(() => hitungAlokasiLaba(100, [0]));
});
