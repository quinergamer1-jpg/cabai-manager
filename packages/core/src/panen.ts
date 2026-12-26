/**
 * Ringkasan panen untuk laporan investor & target balik modal.
 * Rujukan: docs/fitur/04-panen-penjualan.md
 */

export interface PetikanInput {
  kg: number;
  omzet: number;
  hargaPerKg: number;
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
