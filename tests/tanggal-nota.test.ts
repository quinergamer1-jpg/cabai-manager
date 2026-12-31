import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTanggalNota, tanggalHariIniWib, tanggalNotaValid } from "../apps/mobile/src/lib/tanggalNota.ts";

test("tanggal nota memakai WIB dan menolak tanggal tidak nyata", () => {
  assert.equal(tanggalHariIniWib(new Date("2027-01-01T18:00:00Z")), "2027-01-02");
  assert.equal(tanggalNotaValid("2027-02-29"), false);
  assert.equal(tanggalNotaValid("2028-02-29"), true);
  assert.equal(tanggalNotaValid("2027-13-01"), false);
  assert.equal(formatTanggalNota("2027-01-02"), "02/01/2027");
});
