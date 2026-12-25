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
