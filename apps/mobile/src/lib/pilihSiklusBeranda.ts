export function pilihSiklusBeranda<T extends { id: string }>(
  pilihanId: string,
  baris: readonly T[],
): T {
  const terpilih = baris.find((siklus) => siklus.id === pilihanId);
  if (!terpilih) {
    throw new Error("Siklus pilihan tidak ditemukan atau sudah ditutup.");
  }
  return terpilih;
}
