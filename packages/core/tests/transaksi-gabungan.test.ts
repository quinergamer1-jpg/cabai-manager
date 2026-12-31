import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungBiayaAdmin } from "../src/biayaAdmin.ts";
import { bagiPembayaran } from "../src/pembayaranBagian.ts";
import { hitungSelisihSaldo } from "../src/rekonsiliasi.ts";

test("transfer dengan admin dan pencocokan saldo sampai rupiah terakhir", () => {
  const transfer = hitungBiayaAdmin(500000, 2500, "sumber");
  assert.equal(transfer.keluarSumber - transfer.masukTujuan, transfer.biayaAdmin);
  assert.equal(hitungSelisihSaldo(1000000 - transfer.keluarSumber, 497500), 0);
  assert.equal(hitungSelisihSaldo(100000 + transfer.masukTujuan, 599000), -1000);
});

test("pengeluaran gabungan termasuk admin dibagi tanpa kehilangan rupiah", () => {
  const biaya = [100000, 2500];
  const pembayaran = [60000, 42500];
  const bagian = bagiPembayaran(biaya, pembayaran);
  assert.deepEqual(bagian.map((baris) => baris.reduce((a, b) => a + b, 0)), biaya);
  assert.deepEqual(pembayaran.map((_, i) => bagian.reduce((a, b) => a + b[i], 0)), pembayaran);
  assert.throws(() => bagiPembayaran(biaya, [102499]));
});
