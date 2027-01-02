import test from "node:test";
import assert from "node:assert/strict";
import { buatUtangBiayaAktivitas } from "../src/utangAktivitas.ts";

test("biaya aktivitas yang dihutangkan mencatat kreditur tanpa dianggap dibayar", () => {
  const rows = buatUtangBiayaAktivitas([
    { nama: "Kopi", jumlah: 12000, metode: "hutang", pihak: "Pengelola" },
    { nama: "BBM", jumlah: 40000, metode: "tunai", pihak: "" },
    { nama: "Rokok", jumlah: 0, metode: "hutang", pihak: "Warung A" },
  ], {
    siklusId: "siklus-uji",
    tanggal: "2027-01-02",
    referensiId: "aktivitas-uji",
    createdBy: "pengguna-uji",
    kegiatan: "Semprot — Petak A",
  });

  assert.deepEqual(rows, [{
    siklus_id: "siklus-uji",
    tanggal: "2027-01-02",
    pihak: "Pengelola",
    jenis: "lainnya",
    barang_jasa: "Kopi — Semprot — Petak A",
    jumlah: 12000,
    keterangan: "Biaya aktivitas lapangan",
    referensi_tabel: "aplikasi",
    referensi_id: "aktivitas-uji",
    created_by: "pengguna-uji",
  }]);
});

test("utang biaya aktivitas menolak nominal atau kreditur yang tidak valid", () => {
  assert.throws(() => buatUtangBiayaAktivitas([
    { nama: "Makan", jumlah: 10000, metode: "hutang", pihak: "  " },
  ], { siklusId: "s", tanggal: "2027-01-02", referensiId: "a", createdBy: null }), /pihak pemberi hutang/i);
  assert.throws(() => buatUtangBiayaAktivitas([
    { nama: "BBM", jumlah: 1.5, metode: "hutang", pihak: "Pengelola" },
  ], { siklusId: "s", tanggal: "2027-01-02", referensiId: "a", createdBy: null }), /integer rupiah/i);
});
