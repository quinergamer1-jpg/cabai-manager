// lib/biayaBerjalan.ts
// Loader data bersama untuk layar BiayaBerjalanScreen & PDF laporan
// "Biaya Berjalan". Semua angka rupiah integer; kg boleh desimal.

import { supabase } from "./supabase";
import { fetchSiklusAktif } from "./siklusAktif";
import { hitungProyeksiBerjalan, type ProyeksiBerjalan } from "./proyeksi";

export interface PengeluaranRow {
  id: string;
  tanggal: string;
  kategori: string;
  barang_jasa: string;
  total: number;
  kegiatan: string | null;
  metode: string | null;
}

export interface UpahPekerja {
  nama: string;
  totalUpah: number;
  terbayar: number;
  sisa: number;
}

export interface UtangRow {
  jenis: string;
  sisa: number;
}

export interface ProdukTerpakaiRow {
  nama: string;
  qtyTerpakai: number;
  nilaiTerpakai: number;
}

export interface PetikanRow {
  tanggal: string;
  kg: number;
  hargaPerKg: number;
  omzet: number;
}

/** Agregasi biaya per hari petikan (petikan dikelompokkan per tanggal). */
export interface PetikanHari {
  tanggal: string;
  kg: number;
  omzet: number;
  /** Rata-rata tertimbang harga/kg petikan hari itu. */
  hargaPerKg: number;
  /** Pengeluaran berkegiatan Petik/Panen pada tanggal tsb. */
  biayaPanen: number;
  /** Upah absensi jenis_kegiatan=petik pada tanggal tsb. */
  upahPetik: number;
  totalBiaya: number;
}

export interface DataBiayaBerjalan {
  siklusId: string;
  siklusNama: string;
  proj: ProyeksiBerjalan | null;
  pengeluaran: PengeluaranRow[];
  upahList: UpahPekerja[];
  utangList: UtangRow[];
  produkTerpakai: ProdukTerpakaiRow[];
  petikanRows: PetikanRow[];
  /** Rata-rata tertimbang harga_per_kg seluruh petikan siklus. */
  hargaRata2: number | null;
  perPetikanHari: PetikanHari[];
}

/**
 * Muat seluruh data biaya berjalan satu siklus.
 * `sampai` opsional: batasi data per tanggal (untuk laporan periode);
 * komponen tanpa tanggal (utang) tetap kumulatif.
 */
export async function muatDataBiayaBerjalan(
  siklusId: string | null,
  sampai?: string,
): Promise<DataBiayaBerjalan | null> {
  const kolom = "id, nama";
  let s: { id: string; nama: string } | null = null;
  if (siklusId) {
    const { data: list } = await supabase
      .from("siklus")
      .select(kolom)
      .eq("id", siklusId)
      .is("ditutup_at", null)
      .limit(1);
    s = list?.[0] ?? null;
  }
  if (!s) s = await fetchSiklusAktif(kolom);
  if (!s) return null;

  const lte = (q: any) => (sampai ? q.lte("tanggal", sampai) : q);

  const [p, keluar, pekerja, absensi, utang, utPel, produk, petik] = await Promise.all([
    hitungProyeksiBerjalan(s.id, sampai).catch(() => null),
    lte(
      supabase
        .from("pengeluaran")
        .select("id, tanggal, kategori, barang_jasa, total, kegiatan, metode")
        .eq("siklus_id", s.id),
    ).order("tanggal", { ascending: false }).limit(300),
    supabase.from("pekerja").select("id, nama").eq("siklus_id", s.id).is("deleted_at", null),
    lte(
      supabase
        .from("absensi")
        .select("pekerja_id, tanggal, jenis_kegiatan, kegiatan, upah, terbayar, status_bayar")
        .eq("siklus_id", s.id),
    ).limit(5000),
    supabase
      .from("utang")
      .select("id, jenis, jumlah")
      .eq("siklus_id", s.id)
      .eq("status", "belum_lunas")
      .is("deleted_at", null),
    supabase.from("utang_pelunasan").select("utang_id, jumlah").eq("siklus_id", s.id).is("deleted_at", null),
    supabase.from("produk").select("id, nama").is("deleted_at", null),
    lte(
      supabase.from("petikan").select("tanggal, kg, harga_per_kg, omzet").eq("siklus_id", s.id),
    ).order("tanggal", { ascending: false }),
  ]);

  const keluarRows = (keluar.data ?? []) as PengeluaranRow[];

  // Upah per pekerja (akumulasi penuh + sisa belum dibayar)
  const namaMap = new Map((pekerja.data ?? []).map((w: any) => [w.id, w.nama]));
  const upahMap = new Map<string, { total: number; terbayar: number }>();
  for (const a of absensi.data ?? []) {
    const cur = upahMap.get(a.pekerja_id) ?? { total: 0, terbayar: 0 };
    cur.total += Number(a.upah ?? 0);
    cur.terbayar += Number(a.terbayar ?? 0);
    upahMap.set(a.pekerja_id, cur);
  }
  const upahList: UpahPekerja[] = [...upahMap.entries()]
    .map(([id, v]) => ({
      nama: namaMap.get(id) ?? "Pekerja",
      totalUpah: v.total,
      terbayar: v.terbayar,
      sisa: Math.max(0, v.total - v.terbayar),
    }))
    .sort((a, b) => b.totalUpah - a.totalUpah);

  // Utang belum per jenis (sisa setelah pelunasan)
  const pelMap = new Map<string, number>();
  for (const pl of utPel.data ?? []) {
    pelMap.set(pl.utang_id, (pelMap.get(pl.utang_id) ?? 0) + Number(pl.jumlah));
  }
  const utMap = new Map<string, number>();
  for (const u of utang.data ?? []) {
    const sisa = Math.max(0, Number(u.jumlah) - (pelMap.get(u.id) ?? 0));
    utMap.set(u.jenis, (utMap.get(u.jenis) ?? 0) + sisa);
  }
  const utangList: UtangRow[] = [...utMap.entries()]
    .map(([jenis, sisa]) => ({ jenis, sisa }))
    .filter((u) => u.sisa > 0);

  // Produk terpakai bernama (FIFO dari proyeksi)
  const prodMap = new Map((produk.data ?? []).map((pr: any) => [pr.id, pr.nama]));
  const produkTerpakai: ProdukTerpakaiRow[] = (p?.produkTerpakai ?? [])
    .map((pt) => ({
      nama: prodMap.get(pt.produk_id) ?? "Produk",
      qtyTerpakai: pt.qtyTerpakai,
      nilaiTerpakai: pt.nilaiTerpakai,
    }))
    .sort((a, b) => b.nilaiTerpakai - a.nilaiTerpakai);

  // Petikan + harga rata-rata tertimbang
  const petikanRows: PetikanRow[] = (petik.data ?? []).map((r: any) => ({
    tanggal: r.tanggal,
    kg: Number(r.kg ?? 0),
    hargaPerKg: Number(r.harga_per_kg ?? 0),
    omzet: Number(r.omzet ?? 0),
  }));
  const totalKgSemua = petikanRows.reduce((a, r) => a + r.kg, 0);
  const hargaRata2 =
    totalKgSemua > 0
      ? Math.round(petikanRows.reduce((a, r) => a + r.kg * r.hargaPerKg, 0) / totalKgSemua)
      : null;

  // Agregasi per hari petikan: biaya panen (pengeluaran Petik/Panen) + upah petik
  const biayaPanenPerTgl = new Map<string, number>();
  for (const k of keluarRows) {
    if ((k.kegiatan ?? "").startsWith("Petik/Panen")) {
      biayaPanenPerTgl.set(k.tanggal, (biayaPanenPerTgl.get(k.tanggal) ?? 0) + Number(k.total));
    }
  }
  const upahPetikPerTgl = new Map<string, number>();
  for (const a of absensi.data ?? []) {
    const adalahPetik =
      a.jenis_kegiatan === "petik" || (a.kegiatan ?? "").startsWith("Petik");
    if (adalahPetik) {
      upahPetikPerTgl.set(a.tanggal, (upahPetikPerTgl.get(a.tanggal) ?? 0) + Number(a.upah ?? 0));
    }
  }
  const perPetikanHari: PetikanHari[] = (() => {
    const m = new Map<string, PetikanHari>();
    for (const r of petikanRows) {
      const cur = m.get(r.tanggal) ?? {
        tanggal: r.tanggal,
        kg: 0,
        omzet: 0,
        hargaPerKg: 0,
        biayaPanen: 0,
        upahPetik: 0,
        totalBiaya: 0,
      };
      cur.kg += r.kg;
      cur.omzet += r.omzet;
      m.set(r.tanggal, cur);
    }
    for (const h of m.values()) {
      h.hargaPerKg = h.kg > 0 ? Math.round(h.omzet / h.kg) : 0;
      h.biayaPanen = biayaPanenPerTgl.get(h.tanggal) ?? 0;
      h.upahPetik = upahPetikPerTgl.get(h.tanggal) ?? 0;
      h.totalBiaya = h.biayaPanen + h.upahPetik;
    }
    return [...m.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  })();

  return {
    siklusId: s.id,
    siklusNama: s.nama,
    proj: p,
    pengeluaran: keluarRows,
    upahList,
    utangList,
    produkTerpakai,
    petikanRows,
    hargaRata2,
    perPetikanHari,
  };
}
