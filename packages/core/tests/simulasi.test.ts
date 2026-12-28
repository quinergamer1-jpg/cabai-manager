import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  formatKgEkuivalen,
  hitungSimulasiPanen,
  konversiBiayaKeKg,
} from "../src/index.ts";

describe("hitungSimulasiPanen", () => {
  it("menghitung omzet, upah, dan laba dengan benar", () => {
    const h = hitungSimulasiPanen({
      hargaJualPerKg: 15000,
      kgPerPetikan: 20,
      jumlahPetikan: 5,
      jumlahPekerja: 2,
      upahPerPekerja: 50000,
    });
    assert.equal(h.totalKg, 100);
    assert.equal(h.omzetTotal, 1500000);
    assert.equal(h.upahPerPetikan, 100000);
    assert.equal(h.upahTotal, 500000);
    assert.equal(h.labaPerPetikan, 200000);
    assert.equal(h.labaTotal, 1000000);
  });

  it("titik impas = upah per petikan dibagi harga jual", () => {
    const h = hitungSimulasiPanen({
      hargaJualPerKg: 15000,
      kgPerPetikan: 20,
      jumlahPetikan: 1,
      jumlahPekerja: 2,
      upahPerPekerja: 50000,
    });
    assert.equal(h.kgImpianPerPetikan, (100000 / 15000));
    // target laba 50rb → butuh (100rb+50rb)/15rb kg
    const h2 = hitungSimulasiPanen({
      hargaJualPerKg: 15000,
      kgPerPetikan: 20,
      jumlahPetikan: 1,
      jumlahPekerja: 2,
      upahPerPekerja: 50000,
      targetLabaPerPetikan: 50000,
    });
    assert.equal(h2.kgTargetPerPetikan, (150000 / 15000));
  });

  it("harga 0 tidak menghasilkan pembagian nol", () => {
    const h = hitungSimulasiPanen({
      hargaJualPerKg: 0,
      kgPerPetikan: 20,
      jumlahPetikan: 3,
      jumlahPekerja: 1,
      upahPerPekerja: 40000,
    });
    assert.equal(h.kgImpianPerPetikan, 0);
    assert.equal(h.kgTargetPerPetikan, 0);
    assert.equal(h.labaTotal, -120000);
  });

  it("input kosong/tidak valid aman", () => {
    const h = hitungSimulasiPanen({
      hargaJualPerKg: NaN,
      kgPerPetikan: -5,
      jumlahPetikan: 2.7,
      jumlahPekerja: 0,
      upahPerPekerja: -100,
    });
    assert.equal(h.totalKg, 0);
    assert.equal(h.upahTotal, 0);
  });
});

describe("konversiBiayaKeKg", () => {
  it("mengonversi rupiah ke kg ekuivalen", () => {
    assert.equal(konversiBiayaKeKg(50000, 15000), 50000 / 15000);
    assert.equal(konversiBiayaKeKg(2000000, 15000), 2000000 / 15000);
  });
  it("nol/invalid → 0", () => {
    assert.equal(konversiBiayaKeKg(0, 15000), 0);
    assert.equal(konversiBiayaKeKg(50000, 0), 0);
    assert.equal(konversiBiayaKeKg(-100, 15000), 0);
  });
});

describe("formatKgEkuivalen", () => {
  it("format 1 desimal koma", () => {
    assert.equal(formatKgEkuivalen(0), "0 kg");
    assert.match(formatKgEkuivalen(3.3333), /3,3 kg/);
    assert.match(formatKgEkuivalen(133.35), /133,4 kg|133,3 kg/);
  });
});
