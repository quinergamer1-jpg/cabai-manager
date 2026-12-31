/** Baris hasil mengikuti urutan biaya, kolom mengikuti urutan akun pembayaran. */
export function bagiPembayaran(biaya: number[], pembayaran: number[]): number[][] {
  if ([...biaya, ...pembayaran].some((n) => !Number.isSafeInteger(n) || n < 0)) {
    throw new Error("Nominal harus berupa rupiah utuh.");
  }
  const totalBiaya = biaya.reduce((a, b) => a + b, 0);
  const totalBayar = pembayaran.reduce((a, b) => a + b, 0);
  if (!Number.isSafeInteger(totalBiaya) || totalBiaya !== totalBayar) {
    throw new Error("Total pembayaran harus sama dengan total biaya.");
  }
  const sisa = [...pembayaran];
  return biaya.map((nilai) => {
    let perlu = nilai;
    return sisa.map((tersedia, i) => {
      const bagian = Math.min(perlu, tersedia);
      perlu -= bagian;
      sisa[i] -= bagian;
      return bagian;
    });
  });
}
