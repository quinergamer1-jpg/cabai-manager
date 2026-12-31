import { test } from "node:test";
import assert from "node:assert/strict";
import { bolehMasukRekapBiaya } from "../src/rekapBiaya.ts";

test("biaya di luar pagu menunggu persetujuan sebelum masuk rekap", () => {
  assert.equal(bolehMasukRekapBiaya("dalam_pagu"), true);
  assert.equal(bolehMasukRekapBiaya("disetujui"), true);
  assert.equal(bolehMasukRekapBiaya("belum_disetujui"), false);
  assert.equal(bolehMasukRekapBiaya(null), false);
});
