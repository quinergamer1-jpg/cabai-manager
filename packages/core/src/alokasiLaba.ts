import { assertIntegerRupiah } from "./modal.ts";

export function bagiRupiahProporsional(jumlah: number, bobot: number[]): number[] {
  for (const n of [jumlah, ...bobot]) {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error("Nilai rupiah tidak valid");
  }
  const total = bobot.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(total) || bobot.some((b) => !Number.isSafeInteger(b * jumlah))) throw new Error("Nilai terlalu besar");
  if (!total) {
    if (jumlah) throw new Error("Modal aktual belum tercatat");
    return bobot.map(() => 0);
  }
  const bagian = bobot.map((b) => Math.floor(b * jumlah / total));
  let sisa = jumlah - bagian.reduce((a, b) => a + b, 0);
  const urutan = bobot.map((b, i) => ({ i, sisa: b * jumlah % total }))
    .sort((a, b) => b.sisa - a.sisa || a.i - b.i);
  for (const { i } of urutan) if (sisa > 0) { bagian[i]++; sisa--; }
  return bagian;
}

/** MoU 6(4): 40% untuk modal aktual, termasuk aset pengelola; 60% pengelola. */
export function hitungAlokasiLaba(laba: number, kontribusi: number[]): {
  pemilik: number[]; pengelola: number;
} {
  for (const nilai of [laba, ...kontribusi]) {
    assertIntegerRupiah(nilai, "nilai");
    if (nilai < 0 || !Number.isSafeInteger(nilai)) throw new Error("Nilai rupiah tidak valid");
  }
  const total = kontribusi.reduce((a, b) => a + b, 0);
  if (laba > 0 && total === 0) throw new Error("Modal aktual belum tercatat");
  const pool = Math.round(laba * 4000 / 10000);
  if (!Number.isSafeInteger(laba * 4000) || !Number.isSafeInteger(total) ||
      kontribusi.some((k) => !Number.isSafeInteger(k * pool))) throw new Error("Nilai terlalu besar");
  if (total === 0) return { pemilik: kontribusi.map(() => 0), pengelola: laba };
  const bagian = bagiRupiahProporsional(pool, kontribusi);
  return { pemilik: bagian, pengelola: laba - pool };
}
