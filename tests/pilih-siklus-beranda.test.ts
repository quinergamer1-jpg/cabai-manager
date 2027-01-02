import test from "node:test";
import assert from "node:assert/strict";
import { pilihSiklusBeranda } from "../apps/mobile/src/lib/pilihSiklusBeranda.ts";

test("Beranda memakai data dari siklus yang diminta", () => {
  const siklus = pilihSiklusBeranda("uji", [
    { id: "lama", nama: "Siklus lama" },
    { id: "uji", nama: "Siklus UJI" },
  ]);
  assert.equal(siklus.nama, "Siklus UJI");
});

test("Beranda gagal jelas jika siklus pilihan tidak ada, bukan mengganti siklus", () => {
  assert.throws(
    () => pilihSiklusBeranda("uji", [{ id: "lama", nama: "Siklus lama" }]),
    /Siklus pilihan tidak ditemukan atau sudah ditutup/,
  );
});
