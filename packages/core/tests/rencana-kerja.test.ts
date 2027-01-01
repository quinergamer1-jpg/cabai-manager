import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CATATAN_RENCANA,
  PRA_TANAM_SIKLUS_LANJUTAN,
  PRA_TANAM_SIKLUS_PERTAMA,
  RENCANA_KERJA_SIKLUS,
  RINGKASAN_TAHAP_RENCANA,
  TUJUAN_BUDIDAYA,
  varianUntukLahanBaru,
} from "../src/index.ts";

describe("Rencana kerja siklus (konten informatif investor & pengelola)", () => {
  it("memiliki 5 tahap dari persiapan sampai penutupan", () => {
    assert.equal(RENCANA_KERJA_SIKLUS.length, 5);
    assert.match(RENCANA_KERJA_SIKLUS[0].judul, /Pra-tanam/);
    assert.match(RENCANA_KERJA_SIKLUS[4].judul, /Penutupan/);
  });

  it("tahap pra-tanam punya dua varian: siklus pertama dan lanjutan", () => {
    const tahap1 = RENCANA_KERJA_SIKLUS[0];
    assert.ok(tahap1.varian);
    assert.equal(tahap1.varian!.length, 2);
    assert.equal(tahap1.varian![0], PRA_TANAM_SIKLUS_PERTAMA);
    assert.equal(tahap1.varian![1], PRA_TANAM_SIKLUS_LANJUTAN);
    assert.ok(PRA_TANAM_SIKLUS_PERTAMA.kegiatan.some((k) => k.includes("Olah tanah")));
    assert.ok(PRA_TANAM_SIKLUS_PERTAMA.kegiatan.some((k) => k.includes("mulsa")));
    assert.ok(PRA_TANAM_SIKLUS_LANJUTAN.kegiatan.some((k) => k.includes("bibit siap tanam")));
    assert.ok(PRA_TANAM_SIKLUS_LANJUTAN.kegiatan.some((k) => k.includes("Tanpa olah tanah")));
  });

  it("mencantumkan kegiatan lintas-tahap sesuai SOP: kocor awal tanam, hama sejak 7 HST", () => {
    const semua = RENCANA_KERJA_SIKLUS.flatMap((t) => [
      ...(t.kegiatan ?? []),
      ...(t.varian ?? []).flatMap((v) => v.kegiatan),
    ]).join(" ");
    assert.match(semua, /Kocor pupuk sejak awal tanam/);
    assert.match(semua, /Pengendalian hama sejak 7 hari setelah tanam/);
    assert.match(semua, /Pruning tanaman/);
    assert.match(semua, /penyiraman|Penyiraman saat kondisi kemarau/);
  });

  it("memfilter varian sesuai status lahan baru/bekas/tidak diketahui", () => {
    const varian = RENCANA_KERJA_SIKLUS[0].varian!;
    assert.deepEqual(varianUntukLahanBaru(varian, true), [PRA_TANAM_SIKLUS_PERTAMA]);
    assert.deepEqual(varianUntukLahanBaru(varian, false), [PRA_TANAM_SIKLUS_LANJUTAN]);
    assert.equal(varianUntukLahanBaru(varian, null).length, 2);
    assert.equal(varianUntukLahanBaru(varian, undefined).length, 2);
    assert.deepEqual(varianUntukLahanBaru(undefined, true), []);
  });

  it("teks tujuan dan catatan tidak kosong dan berbahasa Indonesia", () => {
    assert.ok(TUJUAN_BUDIDAYA.length > 50);
    assert.ok(CATATAN_RENCANA.length > 20);
    assert.match(RINGKASAN_TAHAP_RENCANA, /Persiapan/);
    assert.match(RINGKASAN_TAHAP_RENCANA, /Pascapanen/);
    for (const t of RENCANA_KERJA_SIKLUS) {
      assert.ok(t.judul.length > 0);
      assert.ok(t.deskripsi.length > 0);
    }
  });
});
