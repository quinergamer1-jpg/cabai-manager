export interface BeliRow {
  produk_id: string | null;
  siklus_id?: string;
  tanggal: string;
  jumlah: number;
  total: number;
}

export interface AppRow {
  produk_id: string | null;
  tanggal: string;
  jumlah_habis: number;
  created_at?: string;
}

export interface PembelianLotTrace extends BeliRow {
  id: string;
  siklus_id: string;
  toko: string;
  nomorNota?: number | null;
}

export interface PemakaianTrace extends AppRow {
  id: string;
  siklus_id: string;
  jenis?: string | null;
  petak?: string | null;
}

/** Menautkan pemakaian ke lot pembelian lama terlebih dahulu (FIFO), hanya dalam siklus yang sama. */
export function lacakPemakaianProdukFifo(
  pembelian: PembelianLotTrace[],
  pemakaian: PemakaianTrace[],
): Array<{
  pemakaian: PemakaianTrace;
  jumlah: number;
  biaya: number;
  sumber: Array<{ pembelian_id: string; toko: string; tanggal: string; nomorNota: number | null; jumlah: number; biaya: number }>;
  jumlahTanpaHarga: number;
}> {
  const lotSisa = [...pembelian]
    .filter((p) => p.produk_id && Number(p.jumlah) > 0)
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id.localeCompare(b.id))
    .map((p) => ({ ...p, sisa: Number(p.jumlah), hargaSatuan: Number(p.total) / Number(p.jumlah) }));
  const aplikasiUrut = [...pemakaian].sort((a, b) => a.tanggal.localeCompare(b.tanggal)
    || String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || a.id.localeCompare(b.id));
  const hasil: ReturnType<typeof lacakPemakaianProdukFifo> = [];
  for (const a of aplikasiUrut) {
    let sisa = Number(a.jumlah_habis);
    let biaya = 0;
    const sumber: Array<{ pembelian_id: string; toko: string; tanggal: string; nomorNota: number | null; jumlah: number; biaya: number }> = [];
    for (const lot of lotSisa) {
      if (sisa <= 0) break;
      if (lot.produk_id !== a.produk_id || lot.siklus_id !== a.siklus_id || lot.tanggal > a.tanggal || lot.sisa <= 0) continue;
      const jumlah = Math.min(sisa, lot.sisa);
      const nilai = Math.round((lot.sisa * lot.hargaSatuan)) - Math.round((lot.sisa - jumlah) * lot.hargaSatuan);
      lot.sisa -= jumlah;
      sisa -= jumlah;
      biaya += nilai;
      sumber.push({ pembelian_id: lot.id, toko: lot.toko, tanggal: lot.tanggal, nomorNota: lot.nomorNota ?? null, jumlah, biaya: nilai });
    }
    hasil.push({ pemakaian: a, jumlah: Number(a.jumlah_habis), biaya, sumber, jumlahTanpaHarga: Number(sisa.toFixed(3)) });
  }
  return hasil;
}

export interface StokProdukRow {
  produk_id: string;
  masuk: number;
  terpakai: number;
  sisa: number;
  biayaPembelian: number;
  estimasiNilaiSisa: number;
  nilaiSisaPasti: boolean;
}

/** Ringkasan stok untuk satu siklus; pemanggil wajib memberi baris dari siklus yang sama. */
export function ringkasStokProdukSiklus(beli: BeliRow[], app: AppRow[]): StokProdukRow[] {
  const masuk = new Map<string, number>();
  const biaya = new Map<string, number>();
  const produkPembalik = new Set<string>();
  for (const b of beli) {
    if (!b.produk_id) continue;
    const jumlah = Number(b.jumlah ?? 0);
    masuk.set(b.produk_id, (masuk.get(b.produk_id) ?? 0) + jumlah);
    biaya.set(b.produk_id, (biaya.get(b.produk_id) ?? 0) + Number(b.total ?? 0));
    if (jumlah < 0) produkPembalik.add(b.produk_id);
  }
  const keluar = new Map<string, number>();
  for (const a of app) if (a.produk_id) {
    keluar.set(a.produk_id, (keluar.get(a.produk_id) ?? 0) + Number(a.jumlah_habis ?? 0));
  }
  const nilaiTerpakai = new Map(hitungBiayaProdukFifo(beli, app).perProduk.map((x) => [x.produk_id, x.nilaiTerpakai]));
  return [...new Set([...masuk.keys(), ...keluar.keys()])].sort().map((produk_id) => {
    const qtyMasuk = Number((masuk.get(produk_id) ?? 0).toFixed(3));
    const qtyPakai = Number((keluar.get(produk_id) ?? 0).toFixed(3));
    const biayaPembelian = Math.round(biaya.get(produk_id) ?? 0);
    const biayaPakai = nilaiTerpakai.get(produk_id) ?? 0;
    const sisa = Number((qtyMasuk - qtyPakai).toFixed(3));
    const nilaiSisaPasti = !produkPembalik.has(produk_id) && sisa >= 0;
    return {
      produk_id,
      masuk: qtyMasuk,
      terpakai: qtyPakai,
      sisa: Math.max(0, sisa),
      biayaPembelian,
      estimasiNilaiSisa: nilaiSisaPasti ? Math.max(0, biayaPembelian - biayaPakai) : 0,
      nilaiSisaPasti,
    };
  });
}

/** Inti perhitungan FIFO — dipisah agar bisa dipakai ulang & dites. */
export function hitungBiayaProdukFifo(
  beli: BeliRow[],
  app: AppRow[],
): {
  terpakai: number;
  totalBeli: number;
  /** Jumlah pemakaian yang belum dapat dinilai karena harga/lots awal tidak tercatat. */
  qtyTidakDiketahui: number;
  perProduk: { produk_id: string; qtyTerpakai: number; nilaiTerpakai: number }[];
} {
  const totalBeli = beli.reduce((a, b) => a + Number(b.total ?? 0), 0);

  // Lot hanya tersedia mulai tanggal pembelian. Jangan memakai harga pembelian
  // yang terjadi setelah suatu aplikasi untuk menilai biaya historis aplikasi itu.
  const lotMap = new Map<string, { sisa: number; hargaSatuan: number }[]>();
  const avgMap = new Map<string, { qty: number; nilai: number }>();
  const beliUrut = [...beli].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  let beliIndex = 0;

  let terpakai = 0;
  let qtyTidakDiketahui = 0;
  const perProdukMap = new Map<string, { qtyTerpakai: number; nilaiTerpakai: number }>();
  const tambahTerpakai = (produkId: string, qty: number, nilai: number) => {
    const cur = perProdukMap.get(produkId) ?? { qtyTerpakai: 0, nilaiTerpakai: 0 };
    cur.qtyTerpakai += qty;
    cur.nilaiTerpakai += nilai;
    perProdukMap.set(produkId, cur);
  };
  const appUrut = [...app].sort(
    (a, b) =>
      a.tanggal.localeCompare(b.tanggal) ||
      String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")),
  );
  for (const a of appUrut) {
    if (!a.produk_id) continue;
    while (beliIndex < beliUrut.length && beliUrut[beliIndex].tanggal <= a.tanggal) {
      const b = beliUrut[beliIndex++];
      if (!b.produk_id) continue;
      const qty = Number(b.jumlah ?? 0);
      const lot = { sisa: qty, hargaSatuan: qty > 0 ? Number(b.total ?? 0) / qty : 0 };
      if (!lotMap.has(b.produk_id)) lotMap.set(b.produk_id, []);
      lotMap.get(b.produk_id)!.push(lot);
      const avg = avgMap.get(b.produk_id) ?? { qty: 0, nilai: 0 };
      avg.qty += qty;
      avg.nilai += Number(b.total ?? 0);
      avgMap.set(b.produk_id, avg);
    }
    let sisaPakai = Number(a.jumlah_habis ?? 0);
    if (sisaPakai <= 0) continue;
    const lots = lotMap.get(a.produk_id) ?? [];
    for (const lot of lots) {
      if (sisaPakai <= 0) break;
      if (lot.sisa <= 0) continue;
      const ambil = Math.min(lot.sisa, sisaPakai);
      terpakai += ambil * lot.hargaSatuan;
      tambahTerpakai(a.produk_id, ambil, ambil * lot.hargaSatuan);
      lot.sisa -= ambil;
      sisaPakai -= ambil;
    }
    // Pemakaian melebihi stok tercatat: fallback harga rata-rata produk.
    if (sisaPakai > 0) {
      const avg = avgMap.get(a.produk_id);
      if (avg && avg.qty > 0) {
        const nilai = sisaPakai * (avg.nilai / avg.qty);
        terpakai += nilai;
        tambahTerpakai(a.produk_id, sisaPakai, nilai);
      } else {
        qtyTidakDiketahui += sisaPakai;
      }
    }
  }
  return {
    terpakai: Math.round(terpakai),
    totalBeli,
    qtyTidakDiketahui: Number(qtyTidakDiketahui.toFixed(3)),
    perProduk: [...perProdukMap.entries()].map(([produk_id, v]) => ({
      produk_id,
      qtyTerpakai: v.qtyTerpakai,
      nilaiTerpakai: Math.round(v.nilaiTerpakai),
    })),
  };
}

/** Estimasi biaya tambahan untuk satu pemakaian berdasarkan lot yang tersisa. */
export function hitungBiayaPemakaianBerikutnya(
  beli: BeliRow[], app: AppRow[], produkId: string, jumlah: number, tanggal: string,
): number | null {
  const pembelian = beli.filter((b) => b.produk_id === produkId);
  if (!pembelian.some((b) => Number(b.jumlah) > 0)) return null;
  const pemakaian = app.filter((a) => a.produk_id === produkId);
  const sebelum = hitungBiayaProdukFifo(pembelian, pemakaian).terpakai;
  const sesudah = hitungBiayaProdukFifo(pembelian, [
    ...pemakaian, { produk_id: produkId, tanggal, jumlah_habis: jumlah, created_at: "9999" },
  ]).terpakai;
  return sesudah - sebelum;
}


