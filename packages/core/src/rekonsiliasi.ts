/** Positif berarti saldo aktual lebih besar daripada saldo catatan. */
export function hitungSelisihSaldo(saldoCatatan: number, saldoAktual: number): number {
  if (!Number.isSafeInteger(saldoCatatan) || !Number.isSafeInteger(saldoAktual) || saldoAktual < 0) {
    throw new Error("Saldo harus berupa rupiah utuh yang valid.");
  }
  const selisih = saldoAktual - saldoCatatan;
  if (!Number.isSafeInteger(selisih)) throw new Error("Selisih saldo terlalu besar.");
  return selisih;
}
