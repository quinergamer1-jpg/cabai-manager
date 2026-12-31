import { test } from "node:test";
import assert from "node:assert/strict";
import { bolehKeluarCadangan, bolehKeluarSiklus, hitungSaldoSiklus } from "../src/saldoSiklus.ts";

test("uang tiga siklus tidak dapat dipakai lintas siklus", () => {
  const saldo = hitungSaldoSiklus({ bca: 100 }, [
    { akunId: "bca", siklusId: "a", arah: "masuk", jumlah: 20, fisik: true },
    { akunId: "bca", siklusId: "b", arah: "masuk", jumlah: 80, fisik: true },
    { akunId: "bca", siklusId: "c", arah: "masuk", jumlah: 50, fisik: false },
    { akunId: "bca", siklusId: "a", arah: "keluar", jumlah: 5, fisik: true },
  ]);
  assert.equal(saldo.fisik.bca, 195);
  assert.equal(saldo.perSiklus.a.bca, 15);
  assert.equal(saldo.belumDialokasikan.bca, 50);
  assert.equal(bolehKeluarSiklus(saldo, "a", "bca", 16), false);
  assert.equal(bolehKeluarSiklus(saldo, "a", "bca", 15), true);
  assert.equal(bolehKeluarSiklus(saldo, "a", "bca", -1), false);
});

test("cadangan adalah bagian saldo fisik dan tidak tersedia untuk belanja biasa", () => {
  const saldo = hitungSaldoSiklus({ kas: 0 }, [
    { akunId: "kas", siklusId: "a", arah: "masuk", jumlah: 100, fisik: true },
  ], [{ akunId: "kas", siklusId: "a", arah: "masuk", jumlah: 40 }]);
  assert.equal(saldo.fisik.kas, 100);
  assert.equal(saldo.tersedia.a.kas, 60);
  assert.equal(bolehKeluarSiklus(saldo, "a", "kas", 61), false);
  assert.equal(bolehKeluarCadangan(saldo, "a", "kas", 40), true);
  assert.equal(bolehKeluarCadangan(saldo, "b", "kas", 1), false);
});

test("transfer akun mempertahankan dana siklus, admin menguranginya", () => {
  const saldo = hitungSaldoSiklus({ tunai: 0, bank: 0 }, [
    { akunId: "bank", siklusId: "a", arah: "masuk", jumlah: 100, fisik: true },
    { akunId: "bank", siklusId: "a", arah: "keluar", jumlah: 41, fisik: true },
    { akunId: "tunai", siklusId: "a", arah: "masuk", jumlah: 40, fisik: true },
  ]);
  assert.equal(saldo.perSiklus.a.bank, 59);
  assert.equal(saldo.perSiklus.a.tunai, 40);
});
