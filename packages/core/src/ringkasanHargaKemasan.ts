export function ringkasHargaKemasan(rows: Array<{ harga: number | null; isi: number | null; satuan: string | null; jenis: string | null }>) {
  const kelompok = new Map<string, { isi: number; satuan: string; jenis: string; harga: number[] }>();
  for (const r of rows) {
    if (r.harga == null || !Number.isSafeInteger(r.harga) || r.harga <= 0 || !r.isi || r.isi <= 0 || !r.satuan || !r.jenis) continue;
    const key = JSON.stringify([r.isi, r.satuan, r.jenis]);
    const g = kelompok.get(key) ?? { isi: r.isi, satuan: r.satuan, jenis: r.jenis, harga: [] };
    g.harga.push(r.harga);
    kelompok.set(key, g);
  }
  return [...kelompok.values()].map((g) => ({ isi: g.isi, satuan: g.satuan, jenis: g.jenis,
    terakhir: g.harga[0], termurah: Math.min(...g.harga), rataRata: Math.round(g.harga.reduce((a, b) => a + b, 0) / g.harga.length), jumlah: g.harga.length }));
}
