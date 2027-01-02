/** Hitung sisa kewajiban dari pokok dan seluruh cicilan aktif dalam rupiah integer. */
export function hitungSisaUtang(jumlah: number, jumlahPelunasan: number): number {
  if (
    !Number.isSafeInteger(jumlah) ||
    !Number.isSafeInteger(jumlahPelunasan) ||
    jumlah < 0 ||
    jumlahPelunasan < 0
  ) {
    throw new RangeError("Nominal utang dan pelunasan harus berupa integer rupiah yang tidak negatif.");
  }
  return Math.max(0, jumlah - jumlahPelunasan);
}
