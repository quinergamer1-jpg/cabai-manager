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

import { hitungBiayaProdukFifo, type BeliRow, type AppRow } from "@cabai/core";
export { hitungBiayaProdukFifo } from "@cabai/core";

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

  const [petik, keluar, ut, utPel, beli, app] = await Promise.all([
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
  ]);

  // Upah belum dibayar dari absensi siklus ini (pekerja kini master global,
  // jadi filter lewat absensi.siklus_id — bukan lagi lewat id pekerja).
  let upahBelum = 0;
  {
    let q = supabase
        .from("v_absensi_aktif")
      .select("upah, terbayar")
      .eq("siklus_id", siklusId)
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
