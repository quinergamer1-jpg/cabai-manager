export function statusRiwayatProduk(rows: Array<{ harga: number | null; koreksi: boolean }>) {
  const beli = rows.filter((r) => !r.koreksi);
  if (beli.some((r) => r.harga != null && r.harga > 0)) return 'ada_harga';
  if (beli.length) return 'harga_belum_diketahui';
  return rows.length ? 'stok_tanpa_harga' : 'belum_dibeli';
}
