import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungBiayaAdmin } from "../src/biayaAdmin.ts";

test("admin transfer dibayar sumber atau akun lain", () => {
  assert.deepEqual(hitungBiayaAdmin(500000, 2500, "sumber"), {
    keluarSumber: 502500, masukTujuan: 500000, keluarLain: 0, biayaAdmin: 2500,
  });
  assert.deepEqual(hitungBiayaAdmin(500000, 2500, "lain"), {
    keluarSumber: 500000, masukTujuan: 500000, keluarLain: 2500, biayaAdmin: 2500,
  });
});

test("admin dipotong penerimaan dan nominal harus rupiah utuh", () => {
  assert.equal(hitungBiayaAdmin(1000000, 5000, "potong").masukTujuan, 995000);
  assert.throws(() => hitungBiayaAdmin(100, 101, "potong"));
  assert.throws(() => hitungBiayaAdmin(100, 0.5, "sumber"));
  assert.equal(hitungBiayaAdmin(100, 0, "sumber").keluarSumber, 100);
});
