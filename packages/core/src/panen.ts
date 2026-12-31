/**
 * Ringkasan panen untuk laporan investor & target balik modal.
 * Rujukan: docs/fitur/04-panen-penjualan.md
 */

import { hitungBiayaProdukFifo, type AppRow, type BeliRow } from "./biayaProdukFifo.ts";

export interface PetikanInput {
  kg: number;
  omzet: number;
  hargaPerKg: number;
}

export interface PetikanBiayaInput {
  id: string;
  tanggal: string;
  omzet: number;
  biayaPanen: number;
  biayaPerawatanTerpakai: number;
  biayaProdukBelumDiketahui?: boolean;
}

export interface PeringatanHasilPetikan {
  status: "aman" | "pantau" | "perlu_keputusan";
  petikanDiperiksa: number;
  idPetikanTerakhir: string | null;
  totalOmzet: number;
  totalBiaya: number;
  selisih: number;
  pesan: string;
}

export interface SumberBiayaPetikan {
  id: string;
  tanggal: string;
  total: number;
  petikan_id?: string | null;
  created_at?: string;
}

export interface PetikanUntukPeringatan extends PetikanBiayaInput {
  created_at?: string;
}

/**
 * Ringkas biaya untuk setiap kejadian petik. Beberapa baris grade yang dibuat
 * dalam satu penyimpanan digabung lewat created_at yang sama. Biaya panen yang
 * tertaut dihitung tepat; biaya umum dan produk terpakai dialokasikan menurut
 * jendela sejak kejadian petik sebelumnya. Pembelian produk sendiri tidak
 * dihitung sebagai biaya pemakaian agar tidak menggandakan nilai stok.
 */
export function hitungBiayaPerKejadianPetik(input: {
  petikan: PetikanUntukPeringatan[];
  pengeluaran: SumberBiayaPetikan[];
  upahBelum: SumberBiayaPetikan[];
  pembelian: BeliRow[];
  aplikasi: AppRow[];
}): PetikanBiayaInput[] {
  const kelompok = new Map<string, { ids: string[]; tanggal: string; omzet: number }>();
  for (const p of [...input.petikan].sort((a, b) => a.tanggal.localeCompare(b.tanggal) || String(a.created_at ?? a.id).localeCompare(String(b.created_at ?? b.id)))) {
    const k = p.tanggal;
    const r = kelompok.get(k) ?? { ids: [], tanggal: p.tanggal, omzet: 0 };
    r.ids.push(p.id);
    r.omzet += Math.round(Number(p.omzet));
    kelompok.set(k, r);
  }
  const events = [...kelompok.values()].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const result: PetikanBiayaInput[] = [];
  let tanggalSebelum: string | null = null;
  let biayaProdukSebelum = 0;
  for (const e of events) {
    const ids = new Set(e.ids);
    const langsung = input.pengeluaran.filter((r) => r.petikan_id && ids.has(r.petikan_id)).reduce((s, r) => s + Math.round(r.total), 0);
    const dalamJendela = (tanggal: string) => tanggal <= e.tanggal && (tanggalSebelum === null || tanggal > tanggalSebelum);
    const umum = input.pengeluaran.filter((r) => !r.petikan_id && dalamJendela(r.tanggal)).reduce((s, r) => s + Math.round(r.total), 0);
    const upah = input.upahBelum.filter((r) => r.petikan_id ? ids.has(r.petikan_id) : dalamJendela(r.tanggal))
      .reduce((s, r) => s + Math.round(r.total), 0);
    const beliSampai = input.pembelian.filter((r) => r.tanggal <= e.tanggal);
    const appSampai = input.aplikasi.filter((r) => r.tanggal <= e.tanggal);
    const biayaProdukHasil = hitungBiayaProdukFifo(beliSampai, appSampai);
    const biayaProdukSampai = biayaProdukHasil.terpakai;
    const biayaProduk = Math.max(0, biayaProdukSampai - biayaProdukSebelum);
    result.push({ id: e.ids[0], tanggal: e.tanggal, omzet: e.omzet, biayaPanen: langsung + umum + upah,
      biayaPerawatanTerpakai: biayaProduk, biayaProdukBelumDiketahui: biayaProdukHasil.qtyTidakDiketahui > 0 });
    biayaProdukSebelum = biayaProdukSampai;
    tanggalSebelum = e.tanggal;
  }
  return result;
}

/**
 * Membandingkan dua petikan terakhir yang berurutan dengan biaya yang benar-benar
 * dialokasikan ke masing-masing petikan. Tidak membagi biaya periode secara rata.
 */
export function cekDuaPetikanDiBawahBiaya(items: PetikanBiayaInput[]): PeringatanHasilPetikan {
  const urut = [...items].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const terakhir = urut.slice(-2);
  if (terakhir.length < 2) {
    return { status: "pantau", petikanDiperiksa: terakhir.length,
      idPetikanTerakhir: terakhir[terakhir.length - 1]?.id ?? null, totalOmzet: terakhir.reduce((s, r) => s + r.omzet, 0),
      totalBiaya: terakhir.reduce((s, r) => s + r.biayaPanen + r.biayaPerawatanTerpakai, 0),
      selisih: 0, pesan: "Perlu dua petikan dengan biaya teralokasi untuk menilai tren." };
  }
  for (const r of terakhir) {
    for (const n of [r.omzet, r.biayaPanen, r.biayaPerawatanTerpakai]) {
      if (!Number.isSafeInteger(n) || n < 0) throw new Error("Nilai hasil dan biaya harus rupiah utuh nonnegatif.");
    }
  }
  const biayaProdukBelumDiketahui = terakhir.some((r) => r.biayaProdukBelumDiketahui);
  const diBawah = terakhir.every((r) => r.omzet < r.biayaPanen + r.biayaPerawatanTerpakai);
  const totalOmzet = terakhir.reduce((s, r) => s + r.omzet, 0);
  const totalBiaya = terakhir.reduce((s, r) => s + r.biayaPanen + r.biayaPerawatanTerpakai, 0);
  const selisih = totalOmzet - totalBiaya;
  return {
    status: biayaProdukBelumDiketahui ? "pantau" : diBawah ? "perlu_keputusan" : "aman",
    petikanDiperiksa: 2,
    idPetikanTerakhir: terakhir[1].id,
    totalOmzet,
    totalBiaya,
    selisih,
    pesan: biayaProdukBelumDiketahui
      ? "Biaya produk terpakai belum lengkap karena ada stok tanpa harga pembelian. Lengkapi harga sebelum menilai petikan."
      : diBawah
      ? "Dua petikan terakhir hasilnya di bawah biaya yang dialokasikan. Tinjau bersama pengelola sebelum menentukan langkah."
      : "Dua petikan terakhir belum menunjukkan dua kali hasil di bawah biaya.",
  };
}

export interface RingkasanPanen {
  totalKg: number;
  totalOmzet: number;
  /** Rata-rata tertimbang: totalOmzet / totalKg, dibulatkan ke rupiah. */
  hargaRata2PerKg: number;
  /** Kebutuhan modal dibagi total kg — beban modal per kg panen. */
  modalPerKg: number;
  /** Selisih harga jual rata-rata vs beban modal per kg. */
  marginPerKg: number;
}

/**
 * Hari keterlambatan jadwal panen sejak petikan terakhir.
 * Tidak menghasilkan badge sebelum panen pertama atau sebelum interval tercapai.
 */
export function hitungBadgePanen(
  tanggalPetikTerakhir: string | null,
  intervalHari: number | null,
  tanggalHariIni: string,
): number | null {
  if (!tanggalPetikTerakhir || !Number.isInteger(intervalHari) || !intervalHari || intervalHari < 1) {
    return null;
  }

  const toUtcDay = (tanggal: string) => {
    const waktu = Date.parse(`${tanggal.slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(waktu) ? null : waktu;
  };
  const waktuTerakhir = toUtcDay(tanggalPetikTerakhir);
  const waktuHariIni = toUtcDay(tanggalHariIni);
  if (waktuTerakhir === null || waktuHariIni === null || waktuHariIni < waktuTerakhir) return null;

  const hariSejakPetik = Math.floor((waktuHariIni - waktuTerakhir) / 86_400_000);
  return hariSejakPetik >= intervalHari ? Math.max(1, hariSejakPetik - intervalHari) : null;
}

/**
 * Ringkasan panen terhadap kebutuhan modal siklus.
 * modalKebutuhan = nilai modal yang diinput saat siklus dibuat
 * (kewajiban pengembalian pengelola), bukan pemakaian aktual.
 */
export function hitungRingkasanPanen(
  items: PetikanInput[],
  modalKebutuhan: number,
): RingkasanPanen {
  const valid = items.filter((p) => Number.isFinite(p.kg) && p.kg > 0);
  const totalKg = Number(valid.reduce((a, p) => a + p.kg, 0).toFixed(3));
  const totalOmzet = valid.reduce((a, p) => a + Math.round(p.kg * p.hargaPerKg), 0);
  if (totalKg <= 0) {
    return { totalKg: 0, totalOmzet: 0, hargaRata2PerKg: 0, modalPerKg: 0, marginPerKg: 0 };
  }
  const hargaRata2PerKg = Math.round(totalOmzet / totalKg);
  const modalPerKg = Math.round(modalKebutuhan / totalKg);
  return {
    totalKg,
    totalOmzet,
    hargaRata2PerKg,
    modalPerKg,
    marginPerKg: hargaRata2PerKg - modalPerKg,
  };
}

/**
 * Target kg panen untuk menutup sisa modal pada harga jual tertentu.
 * Mengembalikan null bila harga <= 0 atau sisa modal <= 0.
 */
export function hitungTargetPanenKg(sisaModal: number, hargaPerKg: number): number | null {
  if (!Number.isFinite(sisaModal) || sisaModal <= 0) return null;
  if (!Number.isFinite(hargaPerKg) || hargaPerKg <= 0) return null;
  // presisi 3 desimal mengikuti numeric(12,3)
  return Math.ceil((sisaModal / hargaPerKg) * 1000) / 1000;
}

export interface ItemKategori {
  kategori: string;
  total: number;
}

export interface ItemPangsa extends ItemKategori {
  /** Pangsa terhadap total, basis 10.000 (mis. 2500 = 25%). */
  pangsaBps: number;
}

/**
 * Kelompokkan nominal per kategori lalu hitung pangsa persentase (basis 10.000).
 * Hanya nilai > 0 yang dihitung; hasil diurutkan terbesar dulu.
 */
export function hitungPangsaKategori(items: ItemKategori[]): ItemPangsa[] {
  const map = new Map<string, number>();
  let grand = 0;
  for (const it of items) {
    const v = Math.round(Number(it.total) || 0);
    if (v <= 0) continue;
    map.set(it.kategori, (map.get(it.kategori) ?? 0) + v);
    grand += v;
  }
  if (grand <= 0) return [];
  return Array.from(map.entries())
    .map(([kategori, total]) => ({
      kategori,
      total,
      pangsaBps: Math.round((total * 10000) / grand),
    }))
    .sort((a, b) => b.total - a.total);
}
