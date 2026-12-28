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
  id: string;
  tanggal: string;
  kg: number;
  grade: string | null;
  hargaPerKg: number;
  omzet: number;
  petakId: string | null;
  pembeli: string | null;
}

export interface PetikanGrade {
  grade: string;
  kg: number;
  hargaPerKg: number;
  omzet: number;
}

export interface UpahPetikPekerja {
  pekerjaId: string;
  nama: string;
  upah: number;
}

/** Satu kali catat petik (bisa multi-grade, satu baris per grade). */
export interface PetikanEvent {
  /** Kunci unik: tanggal|petak|pembeli. */
  key: string;
  tanggal: string;
  petakId: string | null;
  petakNama: string | null;
  grades: PetikanGrade[];
  kg: number;
  omzet: number;
  /** Rata-rata tertimbang harga/kg event ini. */
  hargaPerKg: number;
  /** Id petikan yang direferensikan absensi.petikan_id. */
  petikanIds: string[];
  /** Pengeluaran berkegiatan Petik/Panen tanggal tsb (dialokasi proporsional kg). */
  biayaPanen: number;
  /** Upah per pekerja untuk petikan ini (dari absensi.petikan_id / alokasi tanggal). */
  upahPerPekerja: UpahPetikPekerja[];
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
  perPetikan: PetikanEvent[];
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

  const [p, keluar, pekerja, absensi, utang, utPel, produk, petik, petak] = await Promise.all([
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
        .select("id, pekerja_id, tanggal, petikan_id, jenis_kegiatan, kegiatan, upah, terbayar, status_bayar")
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
      supabase
        .from("petikan")
        .select("id, tanggal, kg, grade, harga_per_kg, omzet, petak_id, pembeli")
        .eq("siklus_id", s.id),
    ).order("tanggal", { ascending: false }),
    supabase.from("petak").select("id, nama").eq("siklus_id", s.id),
  ]);

  const keluarRows = (keluar.data ?? []) as PengeluaranRow[];

  // Upah per pekerja (akumulasi penuh + sisa belum dibayar)
  const namaPekerja = new Map((pekerja.data ?? []).map((w: any) => [w.id, w.nama]));
  const upahMap = new Map<string, { total: number; terbayar: number }>();
  for (const a of absensi.data ?? []) {
    const cur = upahMap.get(a.pekerja_id) ?? { total: 0, terbayar: 0 };
    cur.total += Number(a.upah ?? 0);
    cur.terbayar += Number(a.terbayar ?? 0);
    upahMap.set(a.pekerja_id, cur);
  }
  const upahList: UpahPekerja[] = [...upahMap.entries()]
    .map(([id, v]) => ({
      nama: namaPekerja.get(id) ?? "Pekerja",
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
  const petakMap = new Map((petak.data ?? []).map((x: any) => [x.id, x.nama]));
  const petikanRows: PetikanRow[] = (petik.data ?? []).map((r: any) => ({
    id: r.id,
    tanggal: r.tanggal,
    kg: Number(r.kg ?? 0),
    grade: r.grade ?? null,
    hargaPerKg: Number(r.harga_per_kg ?? 0),
    omzet: Number(r.omzet ?? 0),
    petakId: r.petak_id ?? null,
    pembeli: r.pembeli ?? null,
  }));
  const totalKgSemua = petikanRows.reduce((a, r) => a + r.kg, 0);
  const hargaRata2 =
    totalKgSemua > 0
      ? Math.round(petikanRows.reduce((a, r) => a + r.kg * r.hargaPerKg, 0) / totalKgSemua)
      : null;

  // Kelompokkan petikan per event (satu catatan multi-grade)
  const eventMap = new Map<string, PetikanEvent>();
  for (const r of petikanRows) {
    const key = `${r.tanggal}|${r.petakId ?? ""}|${r.pembeli ?? ""}`;
    let ev = eventMap.get(key);
    if (!ev) {
      ev = {
        key,
        tanggal: r.tanggal,
        petakId: r.petakId,
        petakNama: r.petakId ? petakMap.get(r.petakId) ?? null : null,
        grades: [],
        kg: 0,
        omzet: 0,
        hargaPerKg: 0,
        petikanIds: [],
        biayaPanen: 0,
        upahPerPekerja: [],
        upahPetik: 0,
        totalBiaya: 0,
      };
      eventMap.set(key, ev);
    }
    ev.grades.push({ grade: r.grade ?? "-", kg: r.kg, hargaPerKg: r.hargaPerKg, omzet: r.omzet });
    ev.kg += r.kg;
    ev.omzet += r.omzet;
    ev.petikanIds.push(r.id);
  }
  const events = [...eventMap.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  // Biaya panen per tanggal → alokasi proporsional kg per event di tanggal tsb
  const biayaPanenPerTgl = new Map<string, number>();
  for (const k of keluarRows) {
    if ((k.kegiatan ?? "").startsWith("Petik/Panen")) {
      biayaPanenPerTgl.set(k.tanggal, (biayaPanenPerTgl.get(k.tanggal) ?? 0) + Number(k.total));
    }
  }
  const kgPerTgl = new Map<string, number>();
  for (const ev of events) kgPerTgl.set(ev.tanggal, (kgPerTgl.get(ev.tanggal) ?? 0) + ev.kg);
  for (const ev of events) {
    const totalTgl = biayaPanenPerTgl.get(ev.tanggal) ?? 0;
    const kgTgl = kgPerTgl.get(ev.tanggal) ?? 0;
    ev.biayaPanen = kgTgl > 0 ? Math.round((totalTgl * ev.kg) / kgTgl) : 0;
    ev.hargaPerKg = ev.kg > 0 ? Math.round(ev.omzet / ev.kg) : 0;
  }

  // Upah petik per event: utamakan absensi.petikan_id (presisi per petikan),
  // fallback absensi petik tanpa petikan_id dialokasikan proporsional kg per tanggal.
  const petikanIdKeEvent = new Map<string, PetikanEvent>();
  for (const ev of events) for (const id of ev.petikanIds) petikanIdKeEvent.set(id, ev);
  const upahTerpakaiIds = new Set<string>(); // hindari alokasi ganda utk baris tak tertaut
  const upahPetikPerTgl = new Map<string, { total: number; perPekerja: Map<string, number> }>();
  for (const a of absensi.data ?? []) {
    const adalahPetik = a.petikan_id != null || a.jenis_kegiatan === "petik" || (a.kegiatan ?? "").startsWith("Petik");
    if (!adalahPetik) continue;
    const upah = Number(a.upah ?? 0);
    if (a.petikan_id && petikanIdKeEvent.has(a.petikan_id)) {
      const ev = petikanIdKeEvent.get(a.petikan_id)!;
      const cur = ev.upahPerPekerja.find((u) => u.pekerjaId === a.pekerja_id);
      if (cur) cur.upah += upah;
      else ev.upahPerPekerja.push({ pekerjaId: a.pekerja_id, nama: namaPekerja.get(a.pekerja_id) ?? "Pekerja", upah });
      ev.upahPetik += upah;
      upahTerpakaiIds.add(a.id);
    } else {
      // Tak tertaut ke petikan → pool per tanggal untuk alokasi proporsional
      const t = a.tanggal;
      const cur = upahPetikPerTgl.get(t) ?? { total: 0, perPekerja: new Map<string, number>() };
      cur.total += upah;
      cur.perPekerja.set(a.pekerja_id, (cur.perPekerja.get(a.pekerja_id) ?? 0) + upah);
      upahPetikPerTgl.set(t, cur);
      upahTerpakaiIds.add(a.id);
    }
  }
  for (const ev of events) {
    const pool = upahPetikPerTgl.get(ev.tanggal);
    const kgTgl = kgPerTgl.get(ev.tanggal) ?? 0;
    if (pool && kgTgl > 0 && pool.total > 0) {
      const rasio = ev.kg / kgTgl;
      for (const [pid, upah] of pool.perPekerja) {
        const bagian = Math.round(upah * rasio);
        if (bagian <= 0) continue;
        const cur = ev.upahPerPekerja.find((u) => u.pekerjaId === pid);
        if (cur) cur.upah += bagian;
        else ev.upahPerPekerja.push({ pekerjaId: pid, nama: namaPekerja.get(pid) ?? "Pekerja", upah: bagian });
        ev.upahPetik += bagian;
      }
    }
    ev.upahPerPekerja.sort((a, b) => b.upah - a.upah);
    ev.totalBiaya = ev.biayaPanen + ev.upahPetik;
  }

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
    perPetikan: events,
  };
}
