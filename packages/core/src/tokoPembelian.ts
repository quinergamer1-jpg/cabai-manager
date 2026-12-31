export function punyaTokoPembelian(baris: { tokoId: string | null; tokoBaruNama: string }): boolean {
  return Boolean(baris.tokoId?.trim() || baris.tokoBaruNama.trim());
}
