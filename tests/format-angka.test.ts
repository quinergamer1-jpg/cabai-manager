import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaInputDesimal, formatAngka, formatInputDesimal, formatInputRibuan } from "../apps/mobile/src/lib/format.ts";

test("angka pembelian memakai titik ribuan dan koma desimal", () => {
  assert.equal(formatInputDesimal("50000"), "50.000");
  assert.equal(formatInputDesimal("1234,50"), "1.234,50");
  assert.equal(bacaInputDesimal("1.234,50"), 1234.5);
  assert.equal(bacaInputDesimal("50.000"), 50000);
  assert.equal(formatAngka(50000.5), "50.000,5");
  assert.equal(formatInputRibuan("1200000"), "1.200.000");
  assert.equal(formatInputDesimal("12,"), "12,");
  assert.equal(formatInputDesimal("12."), "12,");
});

