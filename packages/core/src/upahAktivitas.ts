import { assertIntegerRupiah } from "./modal.ts";

export function hitungUpahAktivitas(hari: number, tarifHarian: number, nominalManual?: number): number {
  if (!Number.isFinite(hari) || hari <= 0) throw new Error("Lama kerja harus lebih dari nol.");
  assertIntegerRupiah(tarifHarian, "tarifHarian");
  if (tarifHarian < 0) throw new Error("Tarif tidak boleh negatif.");
  if (nominalManual != null) {
    assertIntegerRupiah(nominalManual, "nominalManual");
    if (nominalManual < 0) throw new Error("Upah tidak boleh negatif.");
    return nominalManual;
  }
  return Math.round(hari * tarifHarian);
}
