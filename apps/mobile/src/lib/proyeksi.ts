// lib/proyeksi.ts
// Perhitungan proyeksi berjalan siklus — dipakai ModalScreen, LaporanScreen,
// dan direplikasi di edge function investor-view & laporan-ringan (Deno).
//
// Biaya produk memakai FIFO: pembelian diurut tanggal, aplikasi menghabiskan
// lot terlama dulu. Kelebihan pemakaian di luar pembelian dinilai pakai
// rata-rata harga beli produk tsb; tanpa pembelian sama sekali = 0.

import { supabase } from "./supabase";

export interface ProyeksiBerjalan {
  omzet: number;
  kgPanen: number;
  biayaOperasional: number;
  upahBelum: number;
  /** Utang belum lunas non-pembelian (pembelian diwakili biaya produk terpakai). */
  utangBelum: number;
  utangPembelian: number;
  totalBeliProduk: number;
  biayaProdukTerpakai: number;
  /** Estimasi nilai persediaan = total beli − terpakai (FIFO). */
  nilaiStokEstimasi: number;
  /** Rincian nilai terpakai per produk (FIFO) untuk analisa konversi kg. */
  produkTerpakai: { produk_id: string; qtyTerpakai: number; nilaiTerpakai: number }[];
  biayaTotal: number;
  labaEstimasi: number;
}

interface BeliRow {
  produk_id: string | null;
  tanggal: string;
  jumlah: number;
  total: number;
}

interface AppRow {
  produk_id: string | null;
  tanggal: string;
  jumlah_habis: number;
  created_at?: string;
}

/** Inti perhitungan FIFO — dipisah agar bisa dipakai ulang & dites. */
export function hitungBiayaProdukFifo(
  beli: BeliRow[],
  app: AppRow[],
): {
  terpakai: number;
  totalBeli: number;
  perProduk: { produk_id: string; qtyTerpakai: number; nilaiTerpakai: number }[];
} {
  const totalBeli = beli.reduce((a, b) => a + Number(b.total ?? 0), 0);

  // Lot per produk, urut tanggal beli (FIFO).
  const lotMap = new Map<string, { sisa: number; hargaSatuan: number }[]>();
  const avgMap = new Map<string, { qty: number; nilai: number }>();
  const beliUrut = [...beli].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  for (const b of beliUrut) {
    if (!b.produk_id) continue;
    const qty = Number(b.jumlah ?? 0);
    const lot = {
      sisa: qty,
      hargaSatuan: qty > 0 ? Number(b.total ?? 0) / qty : 0,
    };
    if (!lotMap.has(b.produk_id)) lotMap.set(b.produk_id, []);
    lotMap.get(b.produk_id)!.push(lot);
    const avg = avgMap.get(b.produk_id) ?? { qty: 0, nilai: 0 };
    avg.qty += qty;
    avg.nilai += Number(b.total ?? 0);
    avgMap.set(b.produk_id, avg);
  }

  let terpakai = 0;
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
      }
    }
  }
  return {
    terpakai: Math.round(terpakai),
    totalBeli,
    perProduk: [...perProdukMap.entries()].map(([produk_id, v]) => ({
      produk_id,
      qtyTerpakai: v.qtyTerpakai,
      nilaiTerpakai: Math.round(v.nilaiTerpakai),
    })),
  };
}

/**
 * Ambil semua data & hitung proyeksi berjalan untuk satu siklus.
 * `sampai` opsional: batasi data per tanggal (untuk laporan periode);
 * tanpa `sampai` = kumulatif sejak awal siklus.
 */
export async function hitungProyeksiBerjalan(
  siklusId: string,
  sampai?: string,
): Promise<ProyeksiBerjalan> {
  const lte = (q: any) => (sampai ? q.lte("tanggal", sampai) : q);

  const [petik, keluar, ut, utPel, beli, app, pekerja] = await Promise.all([
    lte(supabase.from("petikan").select("kg, omzet").eq("siklus_id", siklusId)),
    lte(supabase.from("pengeluaran").select("total").eq("siklus_id", siklusId)),
    supabase
      .from("utang")
      .select("id, jumlah, jenis")
      .eq("siklus_id", siklusId)
      .eq("status", "belum_lunas")
      .is("deleted_at", null),
    supabase.from("utang_pelunasan").select("utang_id, jumlah").eq("siklus_id", siklusId).is("deleted_at", null),
    lte(supabase
      .from("pembelian")
      .select("produk_id, tanggal, jumlah, total")
      .eq("siklus_id", siklusId)),
    lte(supabase
      .from("aplikasi")
      .select("produk_id, tanggal, jumlah_habis, created_at")
      .eq("siklus_id", siklusId)),
    supabase.from("pekerja").select("id").eq("siklus_id", siklusId).is("deleted_at", null),
  ]);

  // Upah belum dibayar dari absensi (butuh id pekerja dulu).
  const pIds = (pekerja.data ?? []).map((p: any) => p.id);
  let upahBelum = 0;
  if (pIds.length > 0) {
    let q = supabase
      .from("absensi")
      .select("upah, terbayar")
      .in("pekerja_id", pIds)
      .eq("status_bayar", "belum");
    if (sampai) q = q.lte("tanggal", sampai);
    const { data: abs } = await q;
    upahBelum = (abs ?? []).reduce((a, r: any) => a + Math.max(0, Number(r.upah) - Number(r.terbayar ?? 0)), 0);
  }

  const pelUt = new Map<string, number>();
  for (const p of utPel.data ?? []) {
    pelUt.set(p.utang_id, (pelUt.get(p.utang_id) ?? 0) + Number(p.jumlah));
  }
  const sisaUtang = (u: any) => Math.max(0, Number(u.jumlah) - (pelUt.get(u.id) ?? 0));
  const utangRows = ut.data ?? [];
  const utangPembelian = utangRows.filter((u: any) => u.jenis === "pembelian").reduce((a, u: any) => a + sisaUtang(u), 0);
  const utangBelum = utangRows.filter((u: any) => u.jenis !== "pembelian").reduce((a, u: any) => a + sisaUtang(u), 0);

  const { terpakai: biayaProdukTerpakai, totalBeli: totalBeliProduk, perProduk: produkTerpakai } =
    hitungBiayaProdukFifo(
    (beli.data ?? []) as BeliRow[],
    (app.data ?? []) as AppRow[],
  );

  const petikRows = (petik.data ?? []) as { omzet: number; kg: number }[];
  const keluarRows = (keluar.data ?? []) as { total: number }[];
  const omzet = petikRows.reduce((a: number, p) => a + Number(p.omzet ?? 0), 0);
  const kgPanen = petikRows.reduce((a: number, p) => a + Number(p.kg ?? 0), 0);
  const biayaOperasional = keluarRows.reduce((a: number, k) => a + Number(k.total ?? 0), 0);
  const biayaTotal = biayaOperasional + upahBelum + utangBelum + biayaProdukTerpakai;

  return {
    omzet,
    kgPanen,
    biayaOperasional,
    upahBelum,
    utangBelum,
    utangPembelian,
    totalBeliProduk,
    biayaProdukTerpakai,
    nilaiStokEstimasi: Math.max(0, totalBeliProduk - biayaProdukTerpakai),
    produkTerpakai,
    biayaTotal,
    labaEstimasi: omzet - biayaTotal,
  };
}
