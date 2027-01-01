import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BASIS_PERSEN,
  cekStatusDana,
  hitungKebutuhanTunai,
  hitungOmzetPetikan,
  hitungPorsiPihak,
  hitungStokProduk,
  hitungTotalPembelian,
  simulasiSiklus,
  validasiPemakaianStok,
  validasiSetoran,
  hitungHst,
  formatWaktuWib,
  hitungRincianPengeluaranOps,
  hitungNotaPembelianProporsional,
  hitungRingkasanPanen,
  hitungTargetPanenKg,
  hitungBadgePanen,
  hitungPangsaKategori,
  hitungPosisiLabaInvestor,
  hitungNilaiStokAkhir,
  hitungAlokasiStokAkhir,
  normalisasiSatuanStok,
  konversiIsiKeSatuanStok,
  ringkasBanyakNota,
  cekDuaPetikanDiBawahBiaya,
  hitungBiayaPerKejadianPetik,
  hitungBiayaProdukFifo,
  hitungPersentaseTerdampak,
  hitungEstimasiKondisiSiklus,
  validasiAlokasiBiayaPetikan,
} from "../src/index.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturePath = resolve(__dirname, "../../../tests/fixtures/contoh-uji.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf-8"));

describe("Fixture contoh-uji.json (MoU Pasal 6 & Proposal Bab 9)", () => {
  for (const kasus of fixture.kasus) {
    it(`lulus kasus ${kasus.id}: ${kasus.deskripsi}`, () => {
      const inp = kasus.input;
      const hasil = simulasiSiklus({
        kebutuhanModal: inp.total,
        asetNilai: inp.aset,
        pctCadanganBps: Math.round(inp.pct * BASIS_PERSEN),
        batasCadangan: inp.target,
        setoranInvestor: inp.setor,
        petikan: inp.petik.map((p: { o: number; b: number }) => ({ omzet: p.o, biaya: p.b })),
        keluarCadangan: inp.keluar.map((k: { s: number; j: number }) => ({
          setelahPetikan: k.s,
          jumlah: k.j,
        })),
      });

      assert.deepEqual(hasil, kasus.expected);
    });
  }
});

describe("Rumus modal, porsi, dan status dana (MoU Pasal 3, 4, 15)", () => {
  it("menghitung kebutuhan dana tunai dengan benar", () => {
    assert.equal(hitungKebutuhanTunai(12_559_000, 2_259_000), 10_300_000);
  });

  it("menolak setoran yang melebihi sisa kebutuhan dana tunai", () => {
    const ok = validasiSetoran(10_300_000, 9_000_000, 1_300_000);
    assert.equal(ok.valid, true);
    assert.equal(ok.sisaKebutuhan, 0);

    const lebih = validasiSetoran(10_300_000, 9_000_000, 1_500_000);
    assert.equal(lebih.valid, false);
    assert.equal(lebih.sisaKebutuhan, 1_300_000);
  });

  it("menghitung porsi dari modal aktual meski target baru terkumpul 80%", () => {
    const sebelum = hitungPorsiPihak({
      kebutuhanModal: 12_559_000,
      asetNilai: 2_259_000,
      totalSetoranDiterima: 5_000_000,
      kontribusiDiakuiPihak: 1_000_000,
      tanggal: "2027-01-20",
    });
    assert.equal(sebelum.sementara, true);
    assert.equal(sebelum.modalDasar, 7_259_000);
    assert.equal(sebelum.porsiBps, 1378);

    const sesudah = hitungPorsiPihak({
      kebutuhanModal: 12_559_000,
      asetNilai: 2_259_000,
      totalSetoranDiterima: 5_000_000,
      kontribusiDiakuiPihak: 1_000_000,
      tanggal: "2027-02-07",
    });
    assert.equal(sesudah.sementara, false);
    assert.equal(sesudah.modalDasar, 7_259_000);
    assert.equal(sesudah.porsiBps, 1378);

    const investorA = hitungPorsiPihak({
      kebutuhanModal: 10_000_000, asetNilai: 0, totalSetoranDiterima: 8_000_000,
      kontribusiDiakuiPihak: 5_000_000, tanggal: "2027-01-20",
    });
    const investorB = hitungPorsiPihak({
      kebutuhanModal: 10_000_000, asetNilai: 0, totalSetoranDiterima: 8_000_000,
      kontribusiDiakuiPihak: 3_000_000, tanggal: "2027-01-20",
    });
    assert.equal(investorA.porsiBps + investorB.porsiBps, 10_000);
  });

  it("simulasi pengembalian memakai modal aktual saat dana hanya terkumpul sebagian", () => {
    const hasil = simulasiSiklus({
      kebutuhanModal: 10_000_000,
      asetNilai: 0,
      totalSetoranDiterima: 8_000_000,
      pctCadanganBps: 0,
      batasCadangan: 0,
      setoranInvestor: 5_000_000,
      petikan: [{ omzet: 8_000_000, biaya: 0 }],
      keluarCadangan: [],
    });
    assert.equal(hasil.porsi_anda, 0.625);
    assert.equal(hasil.modal_anda_kembali, 5_000_000);
    assert.equal(hasil.sisa_modal_setelah_petikan, 0);
  });

  it("mengecek status dana dengan ambang default 75% maupun ambang khusus", () => {
    assert.equal(cekStatusDana(10_300_000, 10_300_000).status, "penuh");
    assert.equal(cekStatusDana(10_300_000, 7_725_000).status, "cukup_minimum");
    assert.equal(cekStatusDana(10_300_000, 7_724_999).status, "di_bawah_minimum");
    assert.equal(cekStatusDana(10_000_000, 6_000_000, 6_000).status, "cukup_minimum");
    assert.equal(cekStatusDana(10_000_000, 5_999_999, 6_000).status, "di_bawah_minimum");
    assert.throws(() => cekStatusDana(10_000_000, 5_000_000, 0), /antara 100 dan 10000/);
  });
});

describe("Rumus operasional: pembelian, stok, dan petikan", () => {
  it("menghitung persentase terdampak dari sampel dan menolak hitungan mustahil", () => {
    assert.equal(hitungPersentaseTerdampak(25, 100), 2500);
    assert.equal(hitungPersentaseTerdampak(0, 20), 0);
    assert.equal(hitungPersentaseTerdampak(null, null), null);
    assert.throws(() => hitungPersentaseTerdampak(21, 20), /tidak boleh melebihi/);
  });

  it("membuat estimasi modal/cadangan dari rekap aktual terakhir saja", () => {
    const hasil = hitungEstimasiKondisiSiklus({
      sisaModal: 9000,
      pengembalianPeriode: [1000, 2000, 3000],
      saldoCadangan: 5000,
      pengeluaranCadanganPeriode: [1000, 2000, 3000],
    });
    assert.equal(hasil.periodeModalEstimasi, 5);
    assert.equal(hasil.periodeCadanganEstimasi, 3);
    assert.equal(hitungEstimasiKondisiSiklus({sisaModal: 9000,pengembalianPeriode:[],saldoCadangan:0,pengeluaranCadanganPeriode:[]}).periodeModalEstimasi, null);
  });

  it("memvalidasi alokasi biaya per petikan tanpa melampaui biaya sumber", () => {
    assert.deepEqual(validasiAlokasiBiayaPetikan(1000, [400, 300]), {valid:true,teralokasi:700,sisa:300});
    assert.equal(validasiAlokasiBiayaPetikan(1000, [700, 301]).valid, false);
    assert.equal(validasiAlokasiBiayaPetikan(1000, [-1]).valid, false);
  });

  it("meminta keputusan hanya setelah dua petikan berturut-turut di bawah biaya teralokasi", () => {
    const hasil = cekDuaPetikanDiBawahBiaya([
      { id: "p1", tanggal: "2027-01-01", omzet: 1000, biayaPanen: 500, biayaPerawatanTerpakai: 100 },
      { id: "p2", tanggal: "2027-01-08", omzet: 400, biayaPanen: 300, biayaPerawatanTerpakai: 200 },
      { id: "p3", tanggal: "2027-01-15", omzet: 450, biayaPanen: 300, biayaPerawatanTerpakai: 200 },
    ]);
    assert.equal(hasil.status, "perlu_keputusan");
    assert.equal(hasil.idPetikanTerakhir, "p3");
    assert.equal(hasil.totalOmzet, 850);
    assert.equal(hasil.totalBiaya, 1000);
  });

  it("belum menyimpulkan risiko dari kurang dari dua petikan", () => {
    const hasil = cekDuaPetikanDiBawahBiaya([
      { id: "p1", tanggal: "2027-01-01", omzet: 1, biayaPanen: 10, biayaPerawatanTerpakai: 5 },
    ]);
    assert.equal(hasil.status, "pantau");
  });

  it("mengaitkan upah, biaya panen, dan produk terpakai ke petikan tanpa menghitung pembelian dua kali", () => {
    const biaya = hitungBiayaPerKejadianPetik({
      petikan: [
        { id: "p1", tanggal: "2027-01-01", omzet: 900, biayaPanen: 0, biayaPerawatanTerpakai: 0, created_at: "a" },
        { id: "p2a", tanggal: "2027-01-08", omzet: 500, biayaPanen: 0, biayaPerawatanTerpakai: 0, created_at: "b" },
        { id: "p2b", tanggal: "2027-01-08", omzet: 300, biayaPanen: 0, biayaPerawatanTerpakai: 0, created_at: "b" },
      ],
      pengeluaran: [
        { id: "e1", tanggal: "2027-01-08", total: 100, petikan_id: "p2a" },
        { id: "e2", tanggal: "2027-01-05", total: 20 },
      ],
      upahBelum: [{ id: "u1", tanggal: "2027-01-08", total: 50, petikan_id: "p2b" }],
      pembelian: [{ produk_id: "obat", tanggal: "2027-01-02", jumlah: 1000, total: 1000 }],
      aplikasi: [{ produk_id: "obat", tanggal: "2027-01-06", jumlah_habis: 200 }],
    });
    assert.equal(biaya.length, 2);
    assert.equal(biaya[1].omzet, 800);
    assert.equal(biaya[1].biayaPanen, 170);
    assert.equal(biaya[1].biayaPerawatanTerpakai, 200);
  });

  it("tidak memberi peringatan pasti bila biaya stok belum punya harga", () => {
    const biaya = hitungBiayaPerKejadianPetik({
      petikan: [
        { id: "p1", tanggal: "2027-01-01", omzet: 10, biayaPanen: 0, biayaPerawatanTerpakai: 0 },
        { id: "p2", tanggal: "2027-01-08", omzet: 10, biayaPanen: 0, biayaPerawatanTerpakai: 0 },
      ],
      pengeluaran: [], upahBelum: [], pembelian: [],
      aplikasi: [{ produk_id: "tanpa-harga", tanggal: "2027-01-02", jumlah_habis: 1 }],
    });
    assert.equal(cekDuaPetikanDiBawahBiaya(biaya).status, "pantau");
  });

  it("tidak memakai pembelian di masa depan untuk menilai pemakaian produk", () => {
    const biaya = hitungBiayaProdukFifo(
      [{ produk_id: "p", tanggal: "2027-01-05", jumlah: 100, total: 1000 }],
      [{ produk_id: "p", tanggal: "2027-01-02", jumlah_habis: 10 }],
    );
    assert.equal(biaya.terpakai, 0);
    assert.equal(biaya.qtyTidakDiketahui, 10);
  });

  it("menstandarkan gram/ml dan mengonversi kg/liter", () => {
    assert.deepEqual(konversiIsiKeSatuanStok(1.5, "kg"), { isi: 1500, satuan: "gram" });
    assert.deepEqual(konversiIsiKeSatuanStok(2, "liter"), { isi: 2000, satuan: "ml" });
    assert.equal(normalisasiSatuanStok("botol"), "pcs");
  });

  it("meringkas beberapa nota dan memisahkan sumber dana", () => {
    const r = ringkasBanyakNota([
      { subtotal: 100_000, ongkir: 10_000, sumberDana: "kas", jumlahProduk: 2 },
      { subtotal: 200_000, ongkir: 0, sumberDana: "pribadi", jumlahProduk: 1 },
    ]);
    assert.equal(r.jumlahNota, 2);
    assert.equal(r.jumlahProduk, 3);
    assert.equal(r.total, 310_000);
    assert.equal(r.perSumberDana.kas, 110_000);
    assert.equal(r.perSumberDana.pribadi, 200_000);
  });
  it("menghitung total pembelian termasuk ongkir", () => {
    assert.equal(hitungTotalPembelian(2.5, 40_000, 15_000), 115_000);
  });

  it("menghitung omzet petikan dibulatkan ke rupiah", () => {
    assert.equal(hitungOmzetPetikan(12.5, 25_000), 312_500);
  });

  it("menghitung stok dan menolak pemakaian melebihi stok", () => {
    const saldo = hitungStokProduk(500, 150);
    assert.equal(saldo, 350);
    assert.equal(validasiPemakaianStok(saldo, 350).valid, true);
    assert.equal(validasiPemakaianStok(saldo, 400).valid, false);
  });

  it("menghitung HST dan memformat waktu WIB dengan benar", () => {
    assert.equal(hitungHst("2026-12-01", "2026-12-24T02:00:00Z"), 23);
    assert.equal(hitungHst("2026-12-25", "2026-12-24T02:00:00Z"), null);
    assert.equal(hitungHst(null, "2026-12-24T02:00:00Z"), null);
    assert.equal(formatWaktuWib("2026-12-24T02:07:00Z"), "24/12/2026 09:07 WIB");
  });

  it("menghitung rincian pengeluaran operasional tenaga kerja dan konsumsi", () => {
    const res = hitungRincianPengeluaranOps({
      jumlahPekerja: 3,
      lamaHari: 1.5,
      upahPerOrang: 55_000,
      biayaTambahan: 45_000,
    });
    assert.equal(res.upahPerPekerja, 82_500);
    assert.equal(res.totalUpah, 247_500);
    assert.equal(res.biayaTambahan, 45_000);
    assert.equal(res.grandTotal, 292_500);
  });

  it("membagi ongkir nota secara proporsional nilai produk dan menghitung biaya per ml/gr", () => {
    const nota = hitungNotaPembelianProporsional(
      [
        { jumlahKemasan: 2, isiPerKemasan: 500, hargaPerKemasan: 100_000 }, // subtotal 200.000 (2/3)
        { jumlahKemasan: 1, isiPerKemasan: 1000, hargaPerKemasan: 100_000 }, // subtotal 100.000 (1/3)
      ],
      30_000,
    );
    assert.equal(nota.totalSubtotal, 300_000);
    assert.equal(nota.grandTotal, 330_000);
    assert.equal(nota.items[0].ongkirProporsional, 20_000);
    assert.equal(nota.items[0].total, 220_000);
    assert.equal(nota.items[0].biayaPerIsi, 220); // 220.000 / 1000 ml
    assert.equal(nota.items[1].ongkirProporsional, 10_000);
    assert.equal(nota.items[1].total, 110_000);
    assert.equal(nota.items[1].biayaPerIsi, 110); // 110.000 / 1000 gr
  });

  it("menghitung ringkasan panen, beban modal per kg, dan target tonase", () => {
    const r = hitungRingkasanPanen(
      [
        { kg: 100, omzet: 8_000_000, hargaPerKg: 80_000 },
        { kg: 50, omzet: 3_000_000, hargaPerKg: 60_000 },
      ],
      10_000_000,
    );
    assert.equal(r.totalKg, 150);
    assert.equal(r.totalOmzet, 11_000_000);
    assert.equal(r.hargaRata2PerKg, Math.round(11_000_000 / 150)); // 73.333
    assert.equal(r.modalPerKg, Math.round(10_000_000 / 150)); // 66.667
    assert.equal(r.marginPerKg, r.hargaRata2PerKg - r.modalPerKg);

    assert.equal(hitungTargetPanenKg(1_000_000, 80_000), 12.5);
    assert.equal(hitungTargetPanenKg(1_000_001, 80_000), 12.501);
    assert.equal(hitungTargetPanenKg(0, 80_000), null);
    assert.equal(hitungTargetPanenKg(1_000_000, 0), null);
    assert.equal(hitungRingkasanPanen([], 10_000_000).totalKg, 0);
  });

  it("memunculkan badge panen setelah interval dari petikan terakhir, bukan sebelum panen pertama", () => {
    assert.equal(hitungBadgePanen(null, 5, "2026-12-26"), null);
    assert.equal(hitungBadgePanen("2026-12-21", 5, "2026-12-25"), null);
    assert.equal(hitungBadgePanen("2026-12-21", 5, "2026-12-26"), 1);
    assert.equal(hitungBadgePanen("2026-12-21", 5, "2026-12-29"), 3);
  });

  it("menghitung sisa hak laba dari rekap berjalan atau alokasi final penutupan", () => {
    assert.deepEqual(
      hitungPosisiLabaInvestor({
        hakLabaBerjalan: 1_200_000,
        dibayarLabaBerjalan: 400_000,
      }),
      { hakLaba: 1_200_000, dibayarLaba: 400_000, sisaLaba: 800_000 },
    );
    assert.deepEqual(
      hitungPosisiLabaInvestor({
        hakLabaBerjalan: 1_200_000,
        dibayarLabaBerjalan: 400_000,
        penutupan: {
          hakLaba: 4_000_000,
          dibayarSebelumPenutupan: 500_000,
          dibayarSetelahPenutupan: 1_000_000,
        },
      }),
      { hakLaba: 4_000_000, dibayarLaba: 1_500_000, sisaLaba: 2_500_000 },
    );
  });

  it("menghitung pangsa kategori dalam basis 10.000", () => {
    const hasil = hitungPangsaKategori([
      { kategori: "tenaga_kerja", total: 600_000 },
      { kategori: "obat", total: 200_000 },
      { kategori: "pupuk_dasar", total: 200_000 },
      { kategori: "kosong", total: 0 },
    ]);
    assert.equal(hasil.length, 3);
    assert.equal(hasil[0].kategori, "tenaga_kerja");
    assert.equal(hasil[0].pangsaBps, 6000); // 60%
    assert.equal(hasil[1].pangsaBps, 2000); // 20%
    assert.deepEqual(
      hasil.map((h) => h.pangsaBps),
      [6000, 2000, 2000],
    );
    assert.deepEqual(hitungPangsaKategori([{ kategori: "a", total: 0 }]), []);
  });
});

describe("Nilai sisa stok/aset saat tutup siklus (kesepakatan baru)", () => {
  it("menghitung nilai stok setelah penyusutan 80% dari estimasi", () => {
    assert.equal(hitungNilaiStokAkhir(1_000_000), 800_000);
    assert.equal(hitungNilaiStokAkhir(1_000_001), 800_001);
    assert.equal(hitungNilaiStokAkhir(0), 0);
    assert.equal(hitungNilaiStokAkhir(500_000, 5000), 250_000);
  });

  it("mengalokasikan nilai stok: tutup modal dulu, sisa jadi laba", () => {
    // Modal belum kembali: semua nilai stok menutup modal
    assert.deepEqual(hitungAlokasiStokAkhir(800_000, 1_000_000), {
      untukModal: 800_000,
      untukLaba: 0,
    });
    // Modal sudah kembali: seluruh nilai stok jadi laba (untuk dibagi 60/40)
    assert.deepEqual(hitungAlokasiStokAkhir(800_000, 0), {
      untukModal: 0,
      untukLaba: 800_000,
    });
    // Sebagian menutup modal, sisanya laba
    assert.deepEqual(hitungAlokasiStokAkhir(800_000, 500_000), {
      untukModal: 500_000,
      untukLaba: 300_000,
    });
  });
});
