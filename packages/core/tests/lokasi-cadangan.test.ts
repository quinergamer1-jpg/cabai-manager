import { test } from "node:test";
import assert from "node:assert/strict";
import { ringkasLokasiCadangan } from "../src/lokasiCadangan.ts";

test("lokasi cadangan memisahkan akun dan mutasi yang belum diketahui", () => {
  const hasil = ringkasLokasiCadangan([
    { id: "1", jenis: "masuk", jumlah: 100, akunId: "kas" },
    { id: "2", jenis: "masuk", jumlah: 80, akunId: null },
    { id: "3", jenis: "keluar", jumlah: 30, akunId: null },
  ], [
    { mutasiId: "2", akunId: "bank", jumlah: 60 },
    { mutasiId: "2", akunId: "kas", jumlah: 20 },
    { mutasiId: "3", akunId: "kas", jumlah: 10 },
  ]);
  assert.deepEqual(hasil.perAkun, { kas: 110, bank: 60 });
  assert.equal(hasil.saldo, 150);
  assert.equal(hasil.belumDiketahui, -20);
  assert.equal(hasil.lengkap, false);
});

test("lokasi berlebih dan mutasi tanpa lokasi tidak dianggap pasti", () => {
  assert.throws(() => ringkasLokasiCadangan([
    { id: "1", jenis: "masuk", jumlah: 10, akunId: null },
  ], [{ mutasiId: "1", akunId: "kas", jumlah: 11 }]));
  const hasil = ringkasLokasiCadangan([
    { id: "1", jenis: "keluar", jumlah: 10, akunId: null },
  ], []);
  assert.equal(hasil.belumDiketahui, -10);
  assert.equal(hasil.lengkap, false);
});
