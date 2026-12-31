/** Nama pembelian dibandingkan tanpa membedakan huruf besar dan spasi berulang. */
export function normalisasiNamaProduk(nama: string): string {
  return nama.trim().replace(/\s+/g, " ").toLowerCase();
}
