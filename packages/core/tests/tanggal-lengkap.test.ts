import test from "node:test";
import assert from "node:assert/strict";
import { formatTanggalLengkap } from "../src/tanggal.ts";

test("format tanggal mencantumkan hari dan tanggal Masehi dalam WIB", () => {
  const hasil = formatTanggalLengkap("2027-01-02");
  assert.match(hasil, /^Sabtu, 2 Januari 2027$/);
});

test("format tanggal dapat menambahkan tanggal Hijriah Umm al-Qura", () => {
  const hasil = formatTanggalLengkap("2027-01-02", true);
  assert.match(hasil, /^Sabtu, 2 Januari 2027 · \d+ \p{L}+ 1448 H$/u);
});

test("tanggal tidak valid tidak diubah diam-diam", () => {
  assert.equal(formatTanggalLengkap("2027-02-30", true), "2027-02-30");
});
