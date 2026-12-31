import { assertIntegerRupiah } from "./modal.ts";
import { hitungMasukCadangan } from "./periode.ts";

/** Hak modal yang belum dialokasikan, berdasarkan kontribusi yang benar-benar tercatat. */
export function hitungSisaHakModal(modalAktual: number, hakSebelumnya: number): number {
  for (const n of [modalAktual, hakSebelumnya]) {
    assertIntegerRupiah(n, "modal");
    if (n < 0) throw new Error("Modal tidak boleh negatif");
  }
  return Math.max(0, modalAktual - hakSebelumnya);
}

/** Batas nominal setelah modal dialokasikan bersifat pengaturan per siklus. */
export function hitungCadanganRekap(kas: number, pct: number, batasSaldo: number,
  saldo: number, sisaHakModal: number, batasSetelahModal: number | null): number {
  if (sisaHakModal > 0 || batasSetelahModal === null) return hitungMasukCadangan(kas, pct, batasSaldo, saldo);
  assertIntegerRupiah(batasSetelahModal, "batasSetelahModal");
  if (batasSetelahModal < 0) throw new Error("Batas cadangan tidak boleh negatif");
  return Math.min(Math.max(0, kas), batasSetelahModal, Math.max(0, batasSaldo - saldo));
}
