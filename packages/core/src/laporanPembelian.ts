export interface BarisLaporanPembelian {
  notaId: string; toko: string; produkId: string; produk: string; merek: string;
  subtotal: number; ongkir: number; adminNota?: number;
  kemasan?: number | null; jenisKemasan?: string | null; isi?: number | null;
  satuanIsi?: string | null; hargaKemasan?: number | null;
  sumber?: string;
}

export function ringkasLaporanPembelian(rows: BarisLaporanPembelian[]) {
  const toko = new Map<string, { nama: string; totalBarang: number; ongkir: number; total: number }>();
  const produk = new Map<string, { nama: string; merek: string; totalBarang: number; ongkir: number; total: number }>();
  const adminNota = new Map<string, number>();
  const sumber = new Map<string, { nama: string; barang: number; ongkir: number; total: number }>();
  const kemasan = new Map<string, { produk: string; merek: string; toko: string; jenis: string; isi: number; satuan: string; jumlah: number; harga: number[] }>();
  let totalBarang = 0, ongkir = 0;
  for (const r of rows) {
    totalBarang += r.subtotal; ongkir += r.ongkir;
    adminNota.set(r.notaId, r.adminNota ?? 0);
    const namaSumber = r.sumber || 'Belum tercatat';
    const s = sumber.get(namaSumber) ?? { nama: namaSumber, barang: 0, ongkir: 0, total: 0 };
    s.barang += r.subtotal; s.ongkir += r.ongkir; s.total = s.barang + s.ongkir; sumber.set(namaSumber, s);
    const t = toko.get(r.toko) ?? { nama: r.toko, totalBarang: 0, ongkir: 0, total: 0 };
    t.totalBarang += r.subtotal; t.ongkir += r.ongkir; t.total = t.totalBarang + t.ongkir; toko.set(r.toko, t);
    const p = produk.get(r.produkId) ?? { nama: r.produk, merek: r.merek, totalBarang: 0, ongkir: 0, total: 0 };
    p.totalBarang += r.subtotal; p.ongkir += r.ongkir; p.total = p.totalBarang + p.ongkir; produk.set(r.produkId, p);
    if (r.kemasan && r.jenisKemasan && r.isi && r.satuanIsi && r.hargaKemasan != null && r.hargaKemasan > 0) {
      const key = JSON.stringify([r.produkId, r.toko, r.jenisKemasan, r.isi, r.satuanIsi]);
      const k = kemasan.get(key) ?? { produk: r.produk, merek: r.merek, toko: r.toko, jenis: r.jenisKemasan, isi: r.isi, satuan: r.satuanIsi, jumlah: 0, harga: [] };
      k.jumlah += r.kemasan; k.harga.push(r.hargaKemasan); kemasan.set(key, k);
    }
  }
  const admin = [...adminNota.values()].reduce((a, b) => a + b, 0);
  const perKemasan = [...kemasan.values()].map(({ harga, ...k }) => ({ ...k, terakhir: harga[0], termurah: Math.min(...harga), rataRata: Math.round(harga.reduce((a, b) => a + b, 0) / harga.length) }));
  return { totalBarang, ongkir, admin, total: totalBarang + ongkir + admin, perToko: [...toko.values()], perProduk: [...produk.values()], perKemasan, perSumber: [...sumber.values()] };
}

export function subtotalPembelianLama(total: number, ongkir: number) { return total - ongkir; }
